import { DocumentRoot } from "@/components/document-root";
import type { Metadata } from "next";
import Script from "next/script";
import { TopAdBanner } from "@/components/ad-banner";
import "./adsense.css";
import "./brand.css";
import "./globals.css";
import "./airport-theme.css";
import "./shopping.css";
import { GoogleAnalytics } from "@/components/google-analytics";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { GA_MEASUREMENT_ID } from "@/lib/analytics";
import { internationalProductIds } from "@/lib/international";
import { products } from "@/lib/site-data";
import { homeAdExperimentBootstrap } from "@/lib/home-ad-experiment";
import { analyticsBootstrap } from "@/lib/analytics-bootstrap";
import { absoluteSiteUrl, DEFAULT_OG_IMAGE } from "@/lib/seo-metadata";
import { SITE_OPERATOR } from "@/lib/site-operator";

const translatedProductSlugs = products
  .filter(product => internationalProductIds.includes(product.id))
  .map(product => product.slug);

const GA_TAG_ID = process.env.NEXT_PUBLIC_GA_TAG_ID ?? SITE_OPERATOR.analyticsTagId;
const GA_ENABLED = Boolean(GA_TAG_ID && GA_MEASUREMENT_ID);


export const metadata: Metadata = {
  metadataBase: new URL(SITE_OPERATOR.serviceUrl),
  title: {
    default: "면세모아 | 면세가 모이는 곳",
    template: "%s | 면세모아",
  },
  description:
    "롯데, 현대, 신라, 신세계면세점 공개가와 국내 판매가를 한 화면에서 비교하고 할인·적립금 이벤트 조건을 분리해 안내합니다.",
  keywords: ["면세모아", "면세점 가격 비교", "공항면세점", "면세가", "국내가 비교", "DFMOA"],
  openGraph: {
    title: "면세모아 | 면세가 모이는 곳",
    description: "공항면세점 공개가와 국내 판매가를 한 번에 비교합니다.",
    url: SITE_OPERATOR.serviceUrl,
    siteName: SITE_OPERATOR.siteName,
    images: [{ url: absoluteSiteUrl(DEFAULT_OG_IMAGE), width: 1200, height: 630, alt: "면세모아 DFMOA" }],
    locale: "ko_KR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "면세모아 | 면세가 모이는 곳",
    description: "공항면세점 공개가와 국내 판매가를 한 번에 비교합니다.",
    images: [absoluteSiteUrl(DEFAULT_OG_IMAGE)],
  },
  icons: {
    icon: [{ url: "/icon.svg?v=20261102", type: "image/svg+xml" }, {url:"/brand/icon-32.png?v=20261102",sizes:"32x32",type:"image/png"}],
    shortcut: "/favicon.ico?v=20261102",
    apple: "/apple-touch-icon.png?v=20261102",
  },
  verification: {
    other: {
      "naver-site-verification": "d68acd4c4ba107da4c92dd5e55d0d3c8dcedbddd",
      "google-adsense-account": "ca-pub-2271072565444318",
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <DocumentRoot>
      <head>
        {GA_ENABLED ? (
          <Script
            id="dfmoa-google-analytics-init"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{
              __html: analyticsBootstrap(GA_TAG_ID, GA_MEASUREMENT_ID) + homeAdExperimentBootstrap(GA_MEASUREMENT_ID),
            }}
          />
        ) : null}
        <link
          rel="alternate"
          type="application/rss+xml"
          title="DFMOA 면세 혜택 리포트"
          href={`${SITE_OPERATOR.serviceUrl}/feed.xml`}
        />
      </head>
      <body>
        <GoogleAnalytics tagId={GA_TAG_ID} measurementId={GA_MEASUREMENT_ID} />
        <a className="skip-link" href="#main-content">
          본문으로 건너뛰기 / Skip to content
        </a>
        <div className="site-shell">
          <SiteHeader translatedProductSlugs={translatedProductSlugs} />
          <TopAdBanner />
          <main id="main-content" tabIndex={-1}>
            {children}
          </main>
          <SiteFooter />
        </div>
      </body>
    </DocumentRoot>
  );
}
