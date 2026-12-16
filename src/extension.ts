import * as vscode from 'vscode';

import {
  LLAMA_EMOJI,
  PEAK_HOURS_LABEL,
  formatRemaining,
  formatStatusText,
  formatUtcTime,
  getPeriodStatus,
  msUntilNextMinute,
  periodEmoji,
  type PeriodStatus,
} from './peakTime';

function formatLocalDateTime(date: Date): string {
  return new Intl.DateTimeFormat(vscode.env.language || undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}

function buildTooltip(status: PeriodStatus): vscode.MarkdownString {
  const emoji = periodEmoji(status.period);
  const remaining = formatRemaining(status.remainingMs);
  const nextLabel =
    status.nextPeriod === 'peak' ? 'peak starts' : 'off-peak starts';
  const pricingNote =
    status.period === 'peak'
      ? 'Peak rates apply (2× off-peak).'
      : 'Off-peak pricing is 50% cheaper than peak.';

  const markdown = new vscode.MarkdownString();
  markdown.appendMarkdown(
    `**${LLAMA_EMOJI} Ollama Cloud DeepSeek** — ${emoji} **${status.period}**\n\n`,
  );
  markdown.appendMarkdown(
    `⏳ **${remaining}** remaining · ${nextLabel} at ${formatUtcTime(status.nextChange)} (${formatLocalDateTime(status.nextChange)})\n\n`,
  );
  markdown.appendMarkdown(
    `📅 Peak hours: ${PEAK_HOURS_LABEL} · weekends are off-peak all day\n\n`,
  );
  markdown.appendMarkdown(`${pricingNote}`);
  return markdown;
}

function buildAccessibilityLabel(status: PeriodStatus): string {
  const nextLabel =
    status.nextPeriod === 'peak' ? 'Peak starts' : 'Off-peak starts';
  return `Ollama Cloud DeepSeek: ${status.period}, ${formatRemaining(status.remainingMs)} remaining. ${nextLabel} at ${formatUtcTime(status.nextChange)} (${formatLocalDateTime(status.nextChange)}).`;
}

export function activate(context: vscode.ExtensionContext): void {
  const statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100,
  );
  statusBarItem.name = 'Ollama Peak Status';

  const render = (): void => {
    const status = getPeriodStatus(Date.now());
    statusBarItem.text = formatStatusText(status);
    statusBarItem.tooltip = buildTooltip(status);
    statusBarItem.accessibilityInformation = {
      label: buildAccessibilityLabel(status),
      role: 'status',
    };
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = (): void => {
    render();
    timer = setTimeout(tick, msUntilNextMinute(Date.now()));
  };

  render();
  timer = setTimeout(tick, msUntilNextMinute(Date.now()));
  statusBarItem.show();

  context.subscriptions.push(
    statusBarItem,
    new vscode.Disposable(() => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
    }),
  );
}
