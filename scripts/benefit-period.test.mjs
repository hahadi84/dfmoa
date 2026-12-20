import test from 'node:test';
import assert from 'node:assert/strict';
import { benefitDay, benefitPeriodLabel, untilNextBenefitDay } from '../src/lib/benefit-period.mjs';

test('benefit dates include the last Korean calendar day regardless of browser timezone', () => {
  const period = { startDate: '2026-12-01', endDate: '2026-12-20' };
  const midnight = Date.parse('2026-12-20T15:00:00Z');
  assert.equal(untilNextBenefitDay(midnight - 1), 1);
  assert.equal(untilNextBenefitDay(midnight), 86_400_000);
  assert.equal(benefitPeriodLabel(period, benefitDay(midnight - 1)), '오늘 종료 예정');
  assert.equal(benefitPeriodLabel(period, benefitDay(midnight)), '기간 종료');
  assert.equal(benefitPeriodLabel(period, '2026-11-30'), '시작 전');
  assert.equal(benefitPeriodLabel(period, '2026-12-01'), null);
  assert.equal(benefitPeriodLabel(period, ''), null);
});

test('a one-day benefit does not imply confirmed availability', () => {
  const period = { startDate: '2028-02-29', endDate: '2028-02-29' };
  assert.equal(benefitPeriodLabel(period, '2028-02-28'), '시작 전');
  assert.equal(benefitPeriodLabel(period, '2028-02-29'), '오늘 종료 예정');
  assert.equal(benefitPeriodLabel(period, '2028-03-01'), '기간 종료');
});

test('legacy, missing, invalid and reversed dates cannot hide an event', () => {
  for (const row of [
    { description: '2020-01-01 ~ 2020-02-01' },
    { endDate: '2020-01-01' },
    { startDate: '2026-02-01', endDate: '2026-02-29' },
    { startDate: '2026-01-31', endDate: '2026-01-01' },
    { startDate: '2026-01-01', endDate: '2026-1-2' },
  ]) assert.equal(benefitPeriodLabel(row, '2026-12-20'), null);
});
