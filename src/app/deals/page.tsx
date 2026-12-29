import type { Metadata } from "next";
import Link from "@/components/app-link";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/json-ld";
import { formatYearMonthSlug, getDealsBuildDate } from "@/lib/monthly-deals";
import { DealMonths } from "@/components/deal-months";
import { monthlyDealReports } from "@/lib/seo-content";

export const metadata: Metadata = {
  title: "월간 면세 혜택",
  description: "월별 면세점 혜택 리포트를 최신 월부터 아카이브까지 모아봅니다.",
  alternates: {
    canonical: "/deals",
  },
};

export default function DealsIndexPage() {
  const buildDate = getDealsBuildDate();
  const currentMonthSlug = formatYearMonthSlug(buildDate);
  const months = monthlyDealReports.map(({ slug, year, month, title, summary, publishedAt, updatedAt }) =>
    ({ slug, year, month, title, summary, publishedAt, updatedAt }));
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "홈", path: "/" },
    { name: "월간 혜택", path: "/deals" },
  ]);

  return (
    <section className="page-section is-tight">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd([breadcrumbJsonLd]) }}
      />
      <div className="container">
        <div className="breadcrumb">
          <Link href="/">홈</Link>
          <span>/</span>
          <span>월간 혜택</span>
        </div>

        <span className="eyebrow" style={{ marginTop: 24 }}>
          Monthly Deals
        </span>
        <h1 className="page-title">월간 면세 혜택</h1>
        <p className="page-description">
          공식 행사 목록에서 기간을 확인한 혜택을 월별로 모았습니다. 확인 가능한 변경 사항은 갱신하고, 이전 월 기록은 보관합니다.
        </p>

        <DealMonths reports={months} buildMonth={currentMonthSlug} />
      </div>
    </section>
  );
}
