const dayMs = 86_400_000;
const kstOffset = 9 * 3_600_000;

export function benefitDay(now = Date.now()) {
  return new Date(now + kstOffset).toISOString().slice(0, 10);
}

export function untilNextBenefitDay(now = Date.now()) {
  return dayMs - ((now + kstOffset) % dayMs);
}

function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/**
 * Dates describe the published window only. They cannot confirm stock or eligibility.
 * @param {{ startDate?: string, endDate?: string }} period
 * @param {string} today
 */
export function benefitPeriodLabel({ startDate, endDate }, today) {
  if (!today || !validDay(startDate) || !validDay(endDate) || endDate < startDate) return null;
  if (today > endDate) return '기간 종료';
  if (today < startDate) return '시작 전';
  if (today === endDate) return '오늘 종료 예정';
  return null;
}
