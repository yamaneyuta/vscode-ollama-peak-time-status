/**
 * Ollama Cloud DeepSeek peak/off-peak schedule.
 *
 * Peak pricing applies Monday–Friday, 12:00–18:00 UTC (end exclusive).
 * Every other time is off-peak, including all day on weekends.
 * Source: https://ollama.com/pricing (verified 2026-12-16).
 */

export type Period = 'peak' | 'off-peak';

export const PEAK_START_HOUR_UTC = 12;
export const PEAK_END_HOUR_UTC = 18;
export const PEAK_HOURS_LABEL = 'Mon–Fri 12:00–18:00 UTC';

export const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const LLAMA_EMOJI = '🦙';
export const PEAK_EMOJI = '🔴';
export const OFF_PEAK_EMOJI = '🟢';

export interface PeriodStatus {
  /** Period in effect at the queried instant. */
  readonly period: Period;
  /** Period that begins at `nextChange`. */
  readonly nextPeriod: Period;
  /** UTC instant at which the current period ends. */
  readonly nextChange: Date;
  /** Milliseconds from the queried instant until `nextChange`. */
  readonly remainingMs: number;
}

function isWeekday(day: number): boolean {
  return day >= 1 && day <= 5;
}

function isPeakAt(date: Date): boolean {
  const hour = date.getUTCHours();
  return (
    isWeekday(date.getUTCDay()) &&
    hour >= PEAK_START_HOUR_UTC &&
    hour < PEAK_END_HOUR_UTC
  );
}

export function getPeriod(nowMs: number): Period {
  return isPeakAt(new Date(nowMs)) ? 'peak' : 'off-peak';
}

/**
 * First weekday 12:00 UTC that is strictly after `now`.
 * Used while off-peak; the next transition is always the start of a peak window.
 */
function nextPeakStart(now: Date): Date {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  const todayStart = Date.UTC(year, month, day, PEAK_START_HOUR_UTC);
  const firstOffset = todayStart > now.getTime() ? 0 : 1;

  for (let offset = firstOffset; offset <= firstOffset + 7; offset += 1) {
    const candidate = Date.UTC(year, month, day + offset, PEAK_START_HOUR_UTC);
    if (isWeekday(new Date(candidate).getUTCDay())) {
      return new Date(candidate);
    }
  }

  // Unreachable: a seven-day span always contains a weekday.
  throw new Error('Failed to find the next peak window');
}

/**
 * Returns the period at `nowMs` and the exact instant the period changes.
 * `remainingMs` is always positive.
 */
export function getPeriodStatus(nowMs: number): PeriodStatus {
  const now = new Date(nowMs);
  const peak = isPeakAt(now);
  const nextChange = peak
    ? new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate(),
          PEAK_END_HOUR_UTC,
        ),
      )
    : nextPeakStart(now);

  return {
    period: peak ? 'peak' : 'off-peak',
    nextPeriod: peak ? 'off-peak' : 'peak',
    nextChange,
    remainingMs: nextChange.getTime() - nowMs,
  };
}

export function periodEmoji(period: Period): string {
  return period === 'peak' ? PEAK_EMOJI : OFF_PEAK_EMOJI;
}

/**
 * Compact remaining-time label, rounded up to whole minutes so a period
 * never shows "0m" while it is still active.
 *
 * Examples: "3h12m", "45m", "2d 18h", "1d 2h 5m".
 */
export function formatRemaining(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    return '0m';
  }

  const totalMinutes = Math.max(1, Math.ceil(remainingMs / MINUTE_MS));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    const parts = [`${days}d`];
    if (hours > 0) {
      parts.push(`${hours}h`);
    }
    if (minutes > 0) {
      parts.push(`${minutes}m`);
    }
    return parts.join(' ');
  }

  if (hours > 0) {
    return minutes > 0 ? `${hours}h${minutes}m` : `${hours}h`;
  }

  return `${minutes}m`;
}

/** Status bar text, e.g. "🦙 🟢 off-peak · 3h12m". */
export function formatStatusText(status: PeriodStatus): string {
  return `${LLAMA_EMOJI} ${periodEmoji(status.period)} ${status.period} · ${formatRemaining(status.remainingMs)}`;
}

/** UTC clock time, e.g. "12:00 UTC". */
export function formatUtcTime(date: Date): string {
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hours}:${minutes} UTC`;
}

/**
 * Milliseconds until the next wall-clock minute boundary. The countdown is
 * displayed in whole minutes, so refreshing on minute boundaries keeps the
 * text in sync with the actual remaining time.
 */
export function msUntilNextMinute(nowMs: number): number {
  const remainder = ((nowMs % MINUTE_MS) + MINUTE_MS) % MINUTE_MS;
  return remainder === 0 ? MINUTE_MS : MINUTE_MS - remainder;
}

export { DAY_MS, HOUR_MS };
