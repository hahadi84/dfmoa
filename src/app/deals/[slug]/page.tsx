import type { Metadata } from "next";
import { BenefitCollectionStatus } from '@/components/benefit-collection-status';
import { BenefitEventList } from '@/components/benefit-event-list';
import benefitSources from '@/lib/benefit-sources.json';
import { notFound } from "next/navigation";
import Link from "@/components/app-link";
import { ContentProductGrid } from "@/components/content-product-grid";
import { JanuaryGuide } from "@/components/january-guide";
import styles from "@/components/january-guide.module.css";
import { januaryGuide } from "@/lib/january-2027";
import { benefitDay } from "@/lib/benefit-period.mjs";
import { getDealsBuildDate } from "@/lib/monthly-deals";
import { buildSeoMetadata, DEFAULT_OG_IMAGE } from "@/lib/seo-metadata";
import { benefitRules } from "@/lib/effective-price";
import { buildBreadcrumbJsonLd, buildMonthlyDealArticleJsonLd } from "@/lib/json-ld";
import { getMonthlyDealReportBySlug, monthlyDealReports } from "@/lib/seo-content";
import { getStoreById, products } from "@/lib/site-data";
import { PreservedPage } from "@/components/preserved-page";
import { getPreservedPage, preservedPages, preservedMetadata } from "@/lib/preserved-pages";

type DealsPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export function generateStaticParams() {
  return [...monthlyDealReports, ...preservedPages.filter((page) => page.path.startsWith("/deals/"))
    .map((page) => ({ slug: page.path.split("/").at(-1)! }))].map((report) => ({
    slug: report.slug,
  }));
}

export async function generateMetadata({ params }: DealsPageProps): Promise<Metadata> {
  const { slug } = await params;
  const report = getMonthlyDealReportBySlug(slug);

  if (getPreservedPage(`/deals/${slug}`)) return preservedMetadata(`/deals/${slug}`);

  if (!report) {
    return {
      title: "혜택 리포트를 찾을 수 없습니다",
      robots: { index: false, follow: true },
    };
  }

  if (slug === januaryGuide.slug) {
    return buildSeoMetadata({
      title: report.title,
      description: report.summary,
      path: `/deals/${slug}`,
      image: { path: DEFAULT_OG_IMAGE, alt: "면세모아" },
      type: "article",
    });
  }

  return {
    title: report.title,
    description: report.summary,
    alternates: {
      canonical: `/deals/${report.slug}`,
    },
  };
}

export default async function DealsPage({ params }: DealsPageProps) {
  const { slug } = await params;
  if (getPreservedPage(`/deals/${slug}`)) return <PreservedPage path={`/deals/${slug}`} />;
  const report = getMonthlyDealReportBySlug(slug);

  if (!report) {
    notFound();
  }

  const isJanuary = slug === januaryGuide.slug;
  const rules = report.benefitRuleIds
    .map((id) => benefitRules.find((rule) => rule.id === id))
    .filter((rule): rule is (typeof benefitRules)[number] => Boolean(rule));
  const relatedProducts = (report.relatedProductIds ?? [])
    .map((id) => products.find((product) => product.id === id))
    .filter((product): product is (typeof products)[number] => Boolean(product));
  const articleJsonLd = buildMonthlyDealArticleJsonLd(report);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "홈", path: "/" },
    { name: "월간 혜택", path: "/deals" },
    { name: report.title, path: `/deals/${report.slug}` },
  ]);

  return (
    <section className="page-section is-tight">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbJsonLd, articleJsonLd]) }}
      />
      <div className="container">
        <div className={isJanuary ? `breadcrumb ${styles.trail}` : "breadcrumb"}>
          <Link href="/">홈</Link>
          <span>/</span>
          <Link href="/deals">월간 혜택</Link>
          <span>/</span>
          <span>{report.year}.{String(report.month).padStart(2, "0")}</span>
        </div>

        {isJanuary ? (
          <article>
            <header className={styles.heading}>
              <h1>{report.title}</h1>
              <p>{report.summary}</p>
            </header>
            <JanuaryGuide buildDay={benefitDay(getDealsBuildDate().getTime())} />
          </article>
        ) : (
          <article className="surface-card content-hero-card">
            <span className="eyebrow">Monthly Deals</span>
            <h1 className="page-title">{report.title}</h1>
            <p className="page-description">{report.summary}</p>
            <div className="report-meta-row">
              <span>발행: {report.publishedAt}</span>
              <span>업데이트: {report.updatedAt}</span>
              <span>제휴/광고 링크 포함 가능</span>
            </div>
          </article>
        )}

        {(report.benefits?.length || rules.length) ? <article className="surface-card" style={{ marginTop: 12 }}>
          <div className="section-head">
            <div>
              {!isJanuary && <span className="eyebrow">Benefit Rules</span>}
              <h2 className="section-title">{isJanuary ? "1월 면세점별 공식 행사 목록" : "면세점별 할인·적립금 이벤트"}</h2>
              <p className="section-copy">
                혜택은 공개 원본 링크 기준으로 정리하며, 실제 적용 여부는 회원 등급·출국 정보·결제수단에 따라 달라질 수
                있습니다.
              </p>
            </div>
          </div>

          <BenefitCollectionStatus coverage={report.coverage} />
          <nav aria-label="면세점별 행사 바로가기" className="chip-row">
            {benefitSources.filter(source=>report.benefits?.some(b=>b.storeId===source.storeId)).map(source=><a className="text-link" key={source.storeId} href={`#benefits-${source.storeId}`}>{source.name} ({report.benefits?.filter(b=>b.storeId===source.storeId).length}개)</a>)}
          </nav>
          {benefitSources.map(source=>{
            const benefits=report.benefits?.filter(b=>b.storeId===source.storeId) ?? [];
            return benefits.length?<section key={source.storeId} id={`benefits-${source.storeId}`} className="report-section">
              <h3 className="section-title">{source.name}</h3>
              <BenefitEventList benefits={benefits.map(b => ({
                title: b.title, type: b.category ?? '공식 행사', url: b.url,
                startDate: b.startDate, endDate: b.endDate,
                description: `${b.startDate} ~ ${b.endDate} · ${b.checkedAt} 목록 확인 · ${b.description}`,
              }))} />
            </section>:null;
          })}
          <div className="deal-rule-grid">
            {rules.map((rule) => {
              const store = getStoreById(rule.sourceId);

              return (
                <article key={rule.id} className="deal-rule-card">
                  <span className="chip is-soft">{store?.name ?? rule.sourceId}</span>
                  <h3 className="card-title">{rule.title}</h3>
                  <p className="section-copy">{rule.note ?? "원본 링크에서 상세 조건을 확인해 주세요."}</p>
                  <div className="report-meta-row">
                    <span>유형: {rule.type}</span>
                    <span>신뢰도: {rule.confidence}</span>
                    <span>마지막 확인: {rule.lastVerifiedAt}</span>
                  </div>
                  {rule.sourceUrl ? (
                    <a className="text-link" href={rule.sourceUrl} target="_blank" rel="noreferrer">
                      원본 혜택 확인
                    </a>
                  ) : null}
                </article>
              );
            })}
          </div>
        </article> : null}

        {!isJanuary && <>
          <ContentProductGrid products={relatedProducts} title="혜택 적용을 확인할 대표 상품" />
          <p className="section-copy"><Link href="/japan">일본 여행 쇼핑: 엔화 환율로 현지가와 면세가 비교하기</Link> · <Link href="/benefit-reports">주간 혜택 보기</Link></p>
        </>}

        {report.sourceLinks.length > 0 && <div style={{ marginTop: 12 }}>
          <article className="surface-card">
            <h2 className="card-title">원본 링크와 마지막 확인일</h2>
            <div className="benefit-link-list">
              {report.sourceLinks.map((link) => (
                <a key={link.url} className="benefit-link-item" href={link.url} target="_blank" rel="noreferrer">
                  <span className="benefit-link-copy">
                    <strong>{link.sourceName}</strong>
                    <small>마지막 확인: {link.lastVerifiedAt}</small>
                  </span>
                  <span className="text-link">원본</span>
                </a>
              ))}
            </div>
          </article>

        </div>}
      </div>
    </section>
  );
}
