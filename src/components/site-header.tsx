"use client";
import { ChevronDown, Globe2, Star } from "lucide-react";
import { useEffect, useRef } from "react";
import { AirportNavigation } from "@/components/airport-navigation";

import { BrandMark } from "@/components/brand-mark";

import { usePathname } from "next/navigation";
import { TravelerHeader, LanguageLinks } from "@/components/traveler-chrome";
import Link from "@/components/app-link";

export function SiteHeader({ translatedProductSlugs }: { translatedProductSlugs: readonly string[] }) {
  const path = usePathname();
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = header.current;
    if (!element) return;
    function dismiss(event: Event) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      element?.querySelectorAll<HTMLDetailsElement>("details[open]").forEach(group => {
        if (!group.contains(target)) group.open = false;
      });
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [path]);
  if (path === "/ja" || path.startsWith("/ja/")) return <TravelerHeader locale="ja" path={path}/>;
  if (path === "/zh" || path.startsWith("/zh/")) return <TravelerHeader locale="zh" path={path}/>;
  if (path === "/en" || path.startsWith("/en/")) return <header className="topbar" lang="en"><div className="container topbar-inner"><Link className="brand" href="/en"><BrandMark/><span className="brand-copy"><strong>DFMOA</strong><span>Korea duty-free comparison</span></span></Link><AirportNavigation label="Main navigation" menuLabel="Menu"><Link href="/en/guide/korea-duty-free-shopping-list">What to buy in Korea</Link><Link href="/en">Shopping home</Link><Link href="/en/guide/incheon-duty-free-pickup">Airport pickup</Link><Link href="/en/compare">Duty free vs tax refund</Link><LanguageLinks path={path}/></AirportNavigation></div></header>;

  const productSlug = path.match(/^\/product\/([^/]+)\/?$/)?.[1];
  const productPath = productSlug && translatedProductSlugs.includes(productSlug) ? `/product/${productSlug}` : "";

  return (
    <header ref={header} className="topbar korean-header" key={path}
      onClick={event => {
        if (event.target instanceof Element && event.target.closest("a")) {
          event.currentTarget.querySelectorAll("details").forEach(group => { group.open = false; });
        }
      }}
      onKeyDown={event => {
        if (event.key !== "Escape" || !(event.target instanceof Element)) return;
        const group = event.target.closest("details[open]");
        if (group instanceof HTMLDetailsElement) {
          group.open = false;
          group.querySelector("summary")?.focus();
        }
      }}>
      <div className="container topbar-inner">
        <Link className="brand" href="/">
          <BrandMark/>
          <span className="brand-copy">
            <strong>면세모아</strong>
          </span>
        </Link>

        <Link className="header-compare" href="/price-compare">가격 비교</Link>
        <AirportNavigation label="주요 메뉴" menuLabel="메뉴">
          <Link href="/category">카테고리</Link>
          <Link href="/brand">브랜드</Link>
          <Link href="/benefits">할인·적립금</Link>
          <Link href="/japan">일본 여행·엔화</Link>
          <Link href="/airport">공항 가이드</Link>
          <details className="header-group" name="ko-header-group">
            <summary>더보기<ChevronDown size={15} aria-hidden /></summary>
            <div><Link href="/methodology">비교 기준</Link><Link href="/benefit-reports">리포트</Link></div>
          </details>
        </AirportNavigation>
        <Link href="/favorites" className="header-favorite" aria-label="관심상품">
          <Star size={19} aria-hidden /><span>관심상품</span>
        </Link>
        <details className="header-group header-languages" name="ko-header-group">
          <summary aria-label="언어 선택"><Globe2 size={19} aria-hidden /><span>한국어</span><ChevronDown size={15} aria-hidden /></summary>
          <nav aria-label="언어 선택">
            <Link href={`/en${productPath}`} lang="en">English</Link>
            <Link href={`/ja${productPath}`} lang="ja">日本語</Link>
            <Link href={`/zh${productPath}`} lang="zh-Hans">简体中文</Link>
          </nav>
        </details>
      </div>
    </header>
  );
}
