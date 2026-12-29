import type { MonthlyDealReport } from "@/lib/content-models";

export function formatYearMonthSlug(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).format(date).slice(0, 7);
}

export function getDealsBuildDate() {
  const override = process.env.DFMOA_DEALS_TODAY;
  const parsed = override ? new Date(override) : new Date();

  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function monthNumber(report: Pick<MonthlyDealReport, "year" | "month">) {
  return report.year * 100 + report.month;
}

export function sortMonthlyDealReports<T extends Pick<MonthlyDealReport, "year" | "month">>(reports: T[]) {
  return [...reports].sort((left, right) => monthNumber(right) - monthNumber(left));
}

// A guide may be written before the first scheduled collection for its month.
// Preserve the editorial copy and the collector's own dated evidence on one URL.
export function withMonthlyGuide(reports: MonthlyDealReport[], guide: MonthlyDealReport) {
  const issue = reports.find(report => report.slug === guide.slug);
  const combined = issue ? {
    ...issue,
    title: guide.title,
    summary: guide.summary,
    publishedAt: guide.publishedAt,
    updatedAt: issue.updatedAt > guide.updatedAt ? issue.updatedAt : guide.updatedAt,
  } : guide;
  return sortMonthlyDealReports([...reports.filter(report => report.slug !== guide.slug), combined]);
}

export function getLatestMonthlyDealReportForDate<T extends Pick<MonthlyDealReport, "year" | "month">>(reports: T[], date: Date) {
  const currentMonth = Number(formatYearMonthSlug(date).replace('-', ''));
  const sortedReports = sortMonthlyDealReports(reports);

  return sortedReports.find((report) => monthNumber(report) <= currentMonth) ?? sortedReports[0] ?? null;
}
