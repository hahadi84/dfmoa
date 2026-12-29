"use client";

import Link from "@/components/app-link";
import type { MonthlyDealReport } from "@/lib/content-models";
import { getLatestMonthlyDealReportForDate, sortMonthlyDealReports } from "@/lib/monthly-deals";
import { useBenefitDay } from "./use-benefit-day";

type Month = Pick<MonthlyDealReport, "slug" | "year" | "month" | "title" | "summary" | "publishedAt" | "updatedAt">;

export function DealMonths({ reports, buildMonth }: { reports: Month[]; buildMonth: string }) {
  const currentMonthSlug = useBenefitDay().slice(0, 7) || buildMonth;
  const months = sortMonthlyDealReports(reports);
  const latestReport = getLatestMonthlyDealReportForDate(months, new Date(`${currentMonthSlug}-01T00:00:00+09:00`));
  const upcoming = months.filter(report => report.slug > currentMonthSlug && report.slug !== latestReport?.slug);
  const archiveReports = months.filter(report => report.slug <= currentMonthSlug && report.slug !== latestReport?.slug);

  return (
    <>
      {upcoming.map(report => (
        <Link className="deal-latest-card" key={report.slug} href={`/deals/${report.slug}`}>
          <h2 className="section-title">{report.title}</h2>
          <p className="section-copy">{report.summary}</p>
          <span className="text-link">{report.month}월 혜택 미리보기</span>
        </Link>
      ))}
      {latestReport ? (
        <Link className="deal-latest-card" href={`/deals/${latestReport.slug}`}>
          <span className="chip is-demo">최신 월</span>
          <h2 className="section-title">{latestReport.title}</h2>
          <p className="section-copy">{latestReport.summary}</p>
          <div className="report-meta-row">
            <span>현재 월 기준: {currentMonthSlug}</span>
            <span>발행: {latestReport.publishedAt}</span>
            <span>업데이트: {latestReport.updatedAt}</span>
          </div>
          <span className="text-link">최신 혜택 리포트 보기</span>
        </Link>
      ) : null}

      <div className="section-head" style={{ marginTop: 18 }}>
        <div>
          <span className="eyebrow">Archive</span>
          <h2 className="section-title">이전 월 아카이브</h2>
          <p className="section-copy">월별 리포트는 최신 월 카드와 분리해 목록으로 제공합니다.</p>
        </div>
      </div>

      <div className="deal-archive-list">
        {archiveReports.map((report) => (
          <Link key={report.slug} className="deal-archive-item" href={`/deals/${report.slug}`}>
            <span className="chip is-soft">
              {report.year}.{String(report.month).padStart(2, "0")}
            </span>
            <span>
              <strong>{report.title}</strong>
              <small>{report.summary}</small>
            </span>
            <span className="text-link">보기</span>
          </Link>
        ))}
      </div>
    </>
  );
}
