import { LocalizedProductFinder } from "@/components/localized-product-finder";
import { KoreaShoppingStart } from "@/components/korea-shopping-start";
import { ShoppingNextSteps } from "@/components/shopping-actions";
import { ShoppingLinks } from "@/components/shopping-guide";
import { AdBanner } from "@/components/ad-banner";
import Link from "@/components/app-link";
import { getEnglishCatalog, type EnglishCatalogItem } from "@/lib/international-catalog";
import { internationalWhiskies } from "@/lib/international-whisky";
import { InternationalWhiskyProduct } from "./international-whisky-product";
import { travelerCopy,type TravelerLocale } from "@/lib/traveler-locales";
import { INTERNATIONAL_UPDATED,internationalSources } from "@/lib/international";
import { TravelerCatalog,TravelerComparison,TravelerRetailerLink } from "@/components/traveler-tools";
import { buildBreadcrumbJsonLd,serializeJsonLd } from "@/lib/json-ld";
export function TravelerHome({locale}:{locale:TravelerLocale}) {
 const t=travelerCopy[locale];return <section className="page-section"><div className="container"><h1 className="page-title">{t.homeTitle}</h1><p className="page-description">{t.intro}</p><LocalizedProductFinder locale={locale} /><nav className="intl-section-nav" aria-label={t.title}><ShoppingLinks locale={locale} /><a href="#traveler-products">{t.products}</a><Link href={`/${locale}/guide/incheon-duty-free-pickup`}>{t.pickup}</Link><Link href={`/${locale}/compare`}>{t.compare}</Link></nav><section className="intl-note"><h2>{t.eligibleTitle}</h2><p>{t.eligible}</p><a href={locale==="ja"?"https://www.shilladfs.com/comm/kr/ja/faqList":internationalSources.shopping} target="_blank" rel="noreferrer">{t.source}{locale==="zh"?"（英文）":""}</a></section><KoreaShoppingStart locale={locale} context="home"/><TravelerCatalog locale={locale} items={getEnglishCatalog()}/><section className="intl-guide-section"><h2 className="section-title">{t.before}</h2><ol>{t.checks.map(text=><li key={text}>{text}</li>)}</ol><p>{t.operator}</p></section><p className="section-copy">{t.checked}: {INTERNATIONAL_UPDATED}</p></div></section>;
}
export function TravelerProduct({locale,item}:{locale:TravelerLocale;item:EnglishCatalogItem}) {
 if (internationalWhiskies[item.id]) return <InternationalWhiskyProduct item={item} locale={locale} />;
 const t=travelerCopy[locale];
 const slug=item.slug;
 return <section className="page-section"><div className="container"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(buildBreadcrumbJsonLd([{name:t.title,path:`/${locale}`},{name:item.name,path:`/${locale}/product/${slug}`}]))}}/><Link href={`/${locale}`}>{t.products}</Link><h1 className="page-title"><span lang="en">{item.name}</span> {t.detailSuffix}</h1><p>{t.size}: {item.volume}</p><TravelerCatalog locale={locale} items={[item]}/><section className="intl-guide-section"><h2 className="section-title">{t.observed}</h2><div className="intl-product-list">{item.offers.map((offer,i)=><article className="intl-product-row" key={i}><div><h3>{t.stores[offer.storeId].name}</h3><p>KRW {offer.krw.toLocaleString(t.format)}{offer.usd?` / USD ${offer.usd.toFixed(2)}`:""}</p><p>{t.listing}: <span lang={/[가-힣]/.test(offer.listingTitle)?"ko":"en"}>{offer.listingTitle}</span></p>{offer.sourceUrl?<a href={offer.sourceUrl} target="_blank" rel="noreferrer">{t.sourcePrice}</a>:null}</div><TravelerRetailerLink locale={locale} storeId={offer.storeId} slug={slug} price={offer.krw}/></article>)}</div></section><section className="intl-guide-section"><h2 className="section-title">{t.retailers}</h2><p>{t.retailerNote}</p><ul>{(Object.keys(t.stores) as Array<keyof typeof t.stores>).map(id=><li key={id}><TravelerRetailerLink locale={locale} storeId={id} slug={slug}/></li>)}</ul></section><AdBanner placement="results"/><section className="intl-note"><h2>{t.exactTitle}</h2><p>{t.exactNote}</p></section><nav className="intl-section-nav"><Link href={`/${locale}/guide/incheon-duty-free-pickup`}>{t.pickup}</Link><Link href={`/${locale}/compare`}>{t.compare}</Link></nav></div></section>;
}
export function TravelerGuide({locale}:{locale:TravelerLocale}) {
 const t=travelerCopy[locale];return <article className="page-section"><div className="container intl-reading"><Link href={`/${locale}`}>{t.title}</Link><h1 className="page-title">{t.pickupTitle}</h1><p className="page-description">{t.pickupIntro}</p><p>{t.checked}: {INTERNATIONAL_UPDATED}</p>{t.pickupSteps.map(([title,body])=><section className="intl-guide-section" key={title}><h2 className="section-title">{title}</h2><p>{body}</p></section>)}<a href={internationalSources.pickup} target="_blank" rel="noreferrer">{t.pickupSourceLabel}</a><AdBanner placement="results"/><ShoppingNextSteps locale={locale}/></div></article>;
}
export function TravelerCompare({locale}:{locale:TravelerLocale}) {
 const t=travelerCopy[locale];return <section className="page-section"><div className="container intl-reading"><Link href={`/${locale}`}>{t.title}</Link><h1 className="page-title">{t.compareTitle}</h1><p className="page-description">{t.compareIntro}</p><TravelerComparison locale={locale}/><section className="intl-guide-section"><h2 className="section-title">{t.refundTitle}</h2><p>{t.refundBody}</p><a href={internationalSources.refund} target="_blank" rel="noreferrer">{t.source}（{t.english}）</a><p>{t.checked}: {INTERNATIONAL_UPDATED}</p></section></div></section>;
}
export function TravelerPrivacy({locale}:{locale:TravelerLocale}) {
 const t=travelerCopy[locale];return <article className="page-section"><div className="container intl-reading"><Link href={`/${locale}`}>DFMOA</Link><h1 className="page-title">{t.privacyTitle}</h1><p>{t.privacyBody}</p><p>{t.contact}: dfmoa.contact@gmail.com</p><Link href="/privacy" lang="ko">{t.fullPrivacy}</Link></div></article>;
}
