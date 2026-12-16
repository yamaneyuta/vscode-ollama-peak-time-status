import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import {
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  PEAK_EMOJI,
  OFF_PEAK_EMOJI,
  formatRemaining,
  formatStatusText,
  formatUtcTime,
  getPeriod,
  getPeriodStatus,
  msUntilNextMinute,
  periodEmoji,
} from './peakTime';

/** UTC timestamp; month is 1-based for readability. */
function utc(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0,
): number {
  return Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
}

function minutes(count: number): number {
  return count * MINUTE_MS;
}

// 2026-12-16 is a Wednesday, 2026-12-14 is a Monday.
const WED = [2026, 12, 16] as const;
const MON = [2026, 12, 14] as const;
const FRI = [2026, 12, 18] as const;

describe('getPeriodStatus', () => {
  it('is off-peak on a weekday morning and counts down to 12:00 UTC', () => {
    const now = utc(...WED, 8, 48);
    const status = getPeriodStatus(now);

    assert.equal(status.period, 'off-peak');
    assert.equal(status.nextPeriod, 'peak');
    assert.equal(status.nextChange.getTime(), utc(...WED, 12, 0));
    assert.equal(status.remainingMs, 3 * HOUR_MS + 12 * MINUTE_MS);
  });

  it('switches to peak at exactly 12:00 UTC', () => {
    const status = getPeriodStatus(utc(...WED, 12, 0));

    assert.equal(status.period, 'peak');
    assert.equal(status.nextPeriod, 'off-peak');
    assert.equal(status.nextChange.getTime(), utc(...WED, 18, 0));
    assert.equal(status.remainingMs, 6 * HOUR_MS);
  });

  it('is still off-peak 1 ms before 12:00 UTC', () => {
    const status = getPeriodStatus(utc(...WED, 12, 0) - 1);

    assert.equal(status.period, 'off-peak');
    assert.equal(status.nextChange.getTime(), utc(...WED, 12, 0));
    assert.equal(status.remainingMs, 1);
  });

  it('is still peak at 17:59:59.999 UTC', () => {
    const status = getPeriodStatus(utc(...WED, 18, 0) - 1);

    assert.equal(status.period, 'peak');
    assert.equal(status.nextChange.getTime(), utc(...WED, 18, 0));
    assert.equal(status.remainingMs, 1);
  });

  it('switches to off-peak at exactly 18:00 UTC and counts down to the next weekday 12:00 UTC', () => {
    const status = getPeriodStatus(utc(...WED, 18, 0));

    assert.equal(status.period, 'off-peak');
    assert.equal(status.nextPeriod, 'peak');
    assert.equal(status.nextChange.getTime(), utc(2026, 12, 17, 12, 0));
    assert.equal(status.remainingMs, 18 * HOUR_MS);
  });

  it('keeps Monday 00:00-11:59 UTC off-peak until Monday 12:00 UTC', () => {
    const status = getPeriodStatus(utc(...MON, 0, 0));
    assert.equal(status.period, 'off-peak');
    assert.equal(status.nextChange.getTime(), utc(...MON, 12, 0));

    const lateMorning = getPeriodStatus(utc(...MON, 11, 59));
    assert.equal(lateMorning.period, 'off-peak');
    assert.equal(lateMorning.nextChange.getTime(), utc(...MON, 12, 0));
    assert.equal(lateMorning.remainingMs, MINUTE_MS);
  });

  it('rolls Friday evening over the weekend to Monday 12:00 UTC', () => {
    const fridayEvening = getPeriodStatus(utc(...FRI, 18, 0));
    assert.equal(fridayEvening.period, 'off-peak');
    assert.equal(fridayEvening.nextChange.getTime(), utc(2026, 12, 21, 12, 0));
    assert.equal(fridayEvening.remainingMs, 66 * HOUR_MS);

    const fridayPeak = getPeriodStatus(utc(...FRI, 17, 59, 59));
    assert.equal(fridayPeak.period, 'peak');
    assert.equal(fridayPeak.nextChange.getTime(), utc(...FRI, 18, 0));
    assert.equal(fridayPeak.remainingMs, 1000);
  });

  it('treats all of Saturday and Sunday as off-peak', () => {
    const saturdayNoon = getPeriodStatus(utc(2026, 12, 19, 12, 0));
    assert.equal(saturdayNoon.period, 'off-peak');
    assert.equal(saturdayNoon.nextChange.getTime(), utc(2026, 12, 21, 12, 0));

    const sundayNight = getPeriodStatus(utc(2026, 12, 20, 23, 59));
    assert.equal(sundayNight.period, 'off-peak');
    assert.equal(sundayNight.nextChange.getTime(), utc(2026, 12, 21, 12, 0));
    assert.equal(sundayNight.remainingMs, 12 * HOUR_MS + MINUTE_MS);
  });

  it('handles month and year boundaries', () => {
    // 2026-12-31 is a Thursday; 2027-01-01 is a Friday.
    const newYearsEvePeak = getPeriodStatus(utc(2026, 12, 31, 12, 0));
    assert.equal(newYearsEvePeak.period, 'peak');
    assert.equal(newYearsEvePeak.nextChange.getTime(), utc(2026, 12, 31, 18, 0));

    const newYearsEveEvening = getPeriodStatus(utc(2026, 12, 31, 18, 0));
    assert.equal(newYearsEveEvening.period, 'off-peak');
    assert.equal(newYearsEveEvening.nextChange.getTime(), utc(2027, 1, 1, 12, 0));

    const newYearsDayEvening = getPeriodStatus(utc(2027, 1, 1, 18, 0));
    assert.equal(newYearsDayEvening.period, 'off-peak');
    assert.equal(newYearsDayEvening.nextChange.getTime(), utc(2027, 1, 4, 12, 0));
  });

  it('stays consistent minute by minute across a full week', () => {
    const start = utc(2026, 12, 14, 0, 0); // Monday 00:00 UTC
    const end = start + 7 * DAY_MS;

    for (let now = start; now < end; now += MINUTE_MS) {
      const date = new Date(now);
      const day = date.getUTCDay();
      const hour = date.getUTCHours();
      const expected =
        day >= 1 && day <= 5 && hour >= 12 && hour < 18
          ? 'peak'
          : 'off-peak';

      const status = getPeriodStatus(now);
      const label = date.toISOString();

      assert.equal(getPeriod(now), expected, label);
      assert.equal(status.period, expected, label);
      assert.equal(
        status.nextPeriod,
        expected === 'peak' ? 'off-peak' : 'peak',
        label,
      );
      assert.ok(status.remainingMs > 0, label);
      assert.equal(
        status.nextChange.getTime() - now,
        status.remainingMs,
        label,
      );
      assert.equal(status.nextChange.getUTCMinutes(), 0, label);
      assert.equal(status.nextChange.getUTCSeconds(), 0, label);
      assert.equal(status.nextChange.getUTCMilliseconds(), 0, label);
      assert.notEqual(
        getPeriod(status.nextChange.getTime()),
        status.period,
        label,
      );

      // Just before the boundary the period is still active and ends at the same instant.
      const justBefore = getPeriodStatus(status.nextChange.getTime() - 1);
      assert.equal(justBefore.period, status.period, label);
      assert.equal(
        justBefore.nextChange.getTime(),
        status.nextChange.getTime(),
        label,
      );
      assert.equal(justBefore.remainingMs, 1, label);
    }
  });
});

describe('formatRemaining', () => {
  it('formats hours and minutes like the status bar sample', () => {
    assert.equal(formatRemaining(minutes(192)), '3h12m');
    assert.equal(formatRemaining(minutes(60)), '1h');
    assert.equal(formatRemaining(minutes(61)), '1h1m');
    assert.equal(formatRemaining(minutes(45)), '45m');
  });

  it('rounds up to whole minutes while a period is active', () => {
    assert.equal(formatRemaining(1), '1m');
    assert.equal(formatRemaining(MINUTE_MS), '1m');
    assert.equal(formatRemaining(MINUTE_MS + 1), '2m');
    assert.equal(formatRemaining(minutes(192) + 1), '3h13m');
  });

  it('formats durations of a day or more with days', () => {
    assert.equal(formatRemaining(minutes(24 * 60)), '1d');
    assert.equal(formatRemaining(minutes(24 * 60 + 5)), '1d 5m');
    assert.equal(formatRemaining(minutes(24 * 60 + 60 + 5)), '1d 1h 5m');
    assert.equal(formatRemaining(minutes(2 * 24 * 60 + 18 * 60)), '2d 18h');
    assert.equal(
      formatRemaining(minutes(2 * 24 * 60 + 18 * 60 + 5)),
      '2d 18h 5m',
    );
  });

  it('returns 0m for non-positive or invalid input', () => {
    assert.equal(formatRemaining(0), '0m');
    assert.equal(formatRemaining(-1000), '0m');
    assert.equal(formatRemaining(Number.NaN), '0m');
  });
});

describe('formatStatusText', () => {
  it('matches the requested off-peak sample exactly', () => {
    const status = getPeriodStatus(utc(...WED, 8, 48));

    assert.equal(formatStatusText(status), '🦙 🟢 off-peak · 3h12m');
  });

  it('shows a red circle while peak is active', () => {
    const status = getPeriodStatus(utc(...WED, 16, 48));

    assert.equal(formatStatusText(status), '🦙 🔴 peak · 1h12m');
  });

  it('shows days over a weekend', () => {
    const status = getPeriodStatus(utc(...FRI, 18, 0));

    assert.equal(formatStatusText(status), '🦙 🟢 off-peak · 2d 18h');
  });
});

describe('helpers', () => {
  it('uses the expected emoji for each period', () => {
    assert.equal(periodEmoji('peak'), PEAK_EMOJI);
    assert.equal(periodEmoji('off-peak'), OFF_PEAK_EMOJI);
    assert.equal(PEAK_EMOJI, '🔴');
    assert.equal(OFF_PEAK_EMOJI, '🟢');
  });

  it('formats next-change times in UTC', () => {
    assert.equal(formatUtcTime(new Date(utc(...WED, 12, 0))), '12:00 UTC');
    assert.equal(formatUtcTime(new Date(utc(...WED, 18, 0))), '18:00 UTC');
    assert.equal(formatUtcTime(new Date(utc(...WED, 8, 5))), '08:05 UTC');
  });

  it('computes the delay to the next minute boundary', () => {
    assert.equal(msUntilNextMinute(0), MINUTE_MS);
    assert.equal(msUntilNextMinute(1), MINUTE_MS - 1);
    assert.equal(msUntilNextMinute(MINUTE_MS - 1), 1);
    assert.equal(msUntilNextMinute(MINUTE_MS), MINUTE_MS);
    assert.equal(msUntilNextMinute(MINUTE_MS + 1), MINUTE_MS - 1);
    assert.equal(msUntilNextMinute(utc(...WED, 8, 48, 30)), 30_000);
  });
});
