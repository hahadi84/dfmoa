"use client";
import { ChevronDown, Globe2, Plane, Star } from "lucide-react";
import { useEffect, useRef } from "react";
import { AirportNavigation } from "@/components/airport-navigation";

import { BrandMark } from "@/components/brand-mark";

import { usePathname } from "next/navigation";
import { LanguageLinks } from "@/components/traveler-chrome";
import Link from "@/components/app-link";

const navigation = {
  en: { lang: "en", menu: "Menu", language: "Language", current: "English", saved: "Saved", prices: "Prices",
    products: "Categories", list: "Shopping list", pickup: "Airport pickup", compare: "Tax refund calculator" },
  ja: { lang: "ja", menu: "メニュー", language: "言語選択", current: "日本語", saved: "お気に入り", prices: "価格比較",
    products: "カテゴリー", list: "買い物リスト", pickup: "空港受取", compare: "税還付の比較" },
  zh: { lang: "zh-Hans", menu: "菜单", language: "选择语言", current: "简体中文", saved: "收藏", prices: "比价",
    products: "商品分类", list: "购物清单", pickup: "机场提货", compare: "退税计算器" },
};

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
  const segment = path.split("/")[1];
  const locale = segment === "en" || segment === "ja" || segment === "zh" ? segment : null;
  const t = locale && navigation[locale];
  const home = locale ? "/" + locale : "/";
  const productSlug = path.match(/^\/product\/([^/]+)\/?$/)?.[1];
  const productPath = productSlug && translatedProductSlugs.includes(productSlug) ? `/product/${productSlug}` : "";

  return (
    <header ref={header} className={`topbar shopping-header ${locale ? "international-header" : "korean-header"}`} lang={t?.lang} key={path}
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
        <Link className="brand" href={home}>
          <BrandMark/>
          <span className="brand-copy">
            <strong>{locale ? "DFMOA" : "면세모아"}</strong>
          </span>
        </Link>

        <Link className="header-compare" href={locale ? home + "#find" : "/price-compare"}>{t?.prices ?? "가격 비교"}</Link>
        {t ? <AirportNavigation label={t.menu} menuLabel={t.menu}>
          <Link href={home + (locale === "en" ? "#english-products" : "#traveler-products")}>{t.products}</Link>
          <Link href={home + "/guide/korea-duty-free-shopping-list"}>{t.list}</Link>
          <Link href={home + "/guide/incheon-duty-free-pickup"}>{t.pickup}</Link>
          <Link href={home + "/compare"}>{t.compare}</Link>
        </AirportNavigation> :
        <AirportNavigation label="주요 메뉴" menuLabel="메뉴">
          <Link href="/category">카테고리</Link>
          <Link href="/brand">브랜드</Link>
          <Link href="/benefits">할인·적립금</Link>
          <Link className="header-flights" href="/flight-deals" aria-current={path === "/flight-deals" ? "page" : undefined}>
            <Plane size={17} aria-hidden />항공권 특가
          </Link>
          <Link href="/japan">일본 여행·엔화</Link>
          <Link href="/airport">공항 가이드</Link>
          <details className="header-group" name="ko-header-group">
            <summary>더보기<ChevronDown size={15} aria-hidden /></summary>
            <div><Link href="/methodology">비교 기준</Link><Link href="/benefit-reports">리포트</Link></div>
          </details>
        </AirportNavigation>}
        <Link href={locale ? home + "#saved" : "/favorites"} className="header-favorite" aria-label={t?.saved ?? "관심상품"}>
          <Star size={19} aria-hidden /><span>{t?.saved ?? "관심상품"}</span>
        </Link>
        <details className="header-group header-languages" name="ko-header-group">
          <summary aria-label={t?.language ?? "언어 선택"}><Globe2 size={19} aria-hidden /><span>{t?.current ?? "한국어"}</span><ChevronDown size={15} aria-hidden /></summary>
          <nav aria-label={t?.language ?? "언어 선택"}>
            {locale ? <LanguageLinks path={path}/> : <>
            <Link href={`/en${productPath}`} lang="en">English</Link>
            <Link href={`/ja${productPath}`} lang="ja">日本語</Link>
            <Link href={`/zh${productPath}`} lang="zh-Hans">简体中文</Link></>}
          </nav>
        </details>
      </div>
    </header>
  );
}
