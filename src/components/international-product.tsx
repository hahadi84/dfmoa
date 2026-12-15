import Link from "@/components/app-link";
import { AdBanner } from "@/components/ad-banner";
import { InternationalProductView } from "./international-product-view";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/json-ld";
import { products } from "@/lib/site-data";
import { market } from "@/lib/international-copy";
import { productName } from "@/lib/international-products";
import type { EnglishCatalogItem } from "@/lib/international-catalog";
import { shoppingPaths } from "@/lib/international";
import { whiskyCopy, whiskyPageText } from "@/lib/international-whisky";
import { travelerCopy } from "@/lib/traveler-locales";
import type { ShoppingLocale } from "@/lib/shopping-guides";

const specifications: Record<string, Record<ShoppingLocale, string>> = {
  p20: {
    en: "One 125ml jar. Refill pouches and multipacks are priced separately.",
    ja: "125mlのジャー1個が対象です。詰め替え用とセット品は含みません。",
    zh: "仅比较125ml单罐装，不含补充装或套装。",
  },
  p9: {
    en: "We could verify 50ml and 100ml Eau de Toilette bottles only. For 75ml, check whether the label says Eau de Parfum.",
    ja: "オードトワレで確認できたのは50mlと100mlです。75mlの場合はオードパルファンの表記をご確認ください。",
    zh: "已核实的淡香水（EDT）规格为50ml和100ml。若为75ml，请确认瓶身是否标注浓香水（EDP）。",
  },
  p116: {
    en: "Eau de Parfum (EDP) 75ml. The Eau de Toilette has a separate price.",
    ja: "オードパルファン（EDP）75mlです。オードトワレとは別に比較します。",
    zh: "仅限75ml浓香水（EDP），淡香水（EDT）单独比价。",
  },
};

export function InternationalProduct({ locale, item }: { locale: ShoppingLocale; item: EnglishCatalogItem }) {
  const product = products.find(row => row.id === item.id)!;
  const whisky = whiskyPageText(item.id, locale);
  const name = productName(product, locale);
  const title = whisky?.title ?? name + (locale === "en" ? " duty-free price" : " " + travelerCopy[locale].detailSuffix);
  const alt = item.id === "p9" ? "p116" : item.id === "p116" ? "p9" : undefined;
  const other = alt && products.find(row => row.id === alt);
  const copy = locale === "en" ? {
    exactTitle: "Before you order", exactNote: "Match size, concentration and pack contents. Check membership discounts, stock and airport pickup with the store before paying.",
    compare: "Compare with a tax-refund store",
  } : travelerCopy[locale];
  const home = "/" + locale;
  const crumbs = [{ name: market[locale].home, path: home }, { name, path: home + "/product/" + item.slug }];
  return <article className="page-section is-tight"><div className="container">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildBreadcrumbJsonLd(crumbs)) }}/>
    <div className="breadcrumb"><Link href={home}>{market[locale].home}</Link><span>/</span><span>{name}</span></div>
    <InternationalProductView locale={locale} item={item} product={product} initialTime={item.buildTimestamp} title={title}
      specification={whisky?.specification ?? specifications[item.id]?.[locale]}>
      {other && <p className="intl-variant">{market[locale].alternate} · <Link href={home + "/product/" + other.slug}>{productName(other, locale)}</Link></p>}
    </InternationalProductView>
    <AdBanner placement="results"/>
    <section className="intl-note"><h2>{copy.exactTitle}</h2><p>{copy.exactNote}</p></section>
    <nav className="intl-section-nav" aria-label={market[locale].menu}>
      <Link href={home + "/guide/incheon-duty-free-pickup"}>{whiskyCopy[locale].pickup}</Link>
      <Link href={home + "/compare"}>{copy.compare}</Link>
      {item.id === "p3" && <Link href={home + shoppingPaths.serum}>
        {{en: "Sulwhasoo 90ml shopping guide", ja: "雪花秀90mlの購入ガイド", zh: "雪花秀90ml购买指南"}[locale]}
      </Link>}
      <Link href={home + shoppingPaths.list}>{market[locale].menu}</Link>
      {locale === "en" && <Link href="/en/travelers">Arrival-country shopping guides</Link>}
      <Link href={"/product/" + item.slug} lang="ko">한국어 상품 페이지</Link>
    </nav>
  </div></article>;
}
