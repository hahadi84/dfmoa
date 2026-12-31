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

/**
 * On the static page we only know how many entries were collected.
 * After hydration, count dated windows, without claiming eligibility.
 * @param {{ startDate?: string, endDate?: string }[]} periods
 * @param {string} today
 * @param {boolean} failed
 */
export function benefitCountLabel(periods, today, failed) {
  if (failed) return '목록 미확인';
  if (!today) return `수록 ${periods.length}개`;
  if (!periods.length) return '수록 0개';
  const active = periods.filter(({ startDate, endDate }) =>
    startDate && endDate && validDay(startDate) && validDay(endDate) &&
    startDate <= today && today <= endDate
  );
  return `기간 내 ${active.length}개`;
}
