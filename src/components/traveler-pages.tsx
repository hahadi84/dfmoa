import { LocalizedProductFinder } from "@/components/localized-product-finder";
import { KoreaShoppingStart } from "@/components/korea-shopping-start";
import { ShoppingNextSteps } from "@/components/shopping-actions";
import { ShoppingLinks } from "@/components/shopping-guide";
import { AdBanner } from "@/components/ad-banner";
import Link from "@/components/app-link";
import { travelerCopy,type TravelerLocale } from "@/lib/traveler-locales";
import { INTERNATIONAL_UPDATED,internationalSources } from "@/lib/international";
import { TravelerComparison } from "@/components/traveler-tools";
export function TravelerHome({locale}:{locale:TravelerLocale}) {
 const t=travelerCopy[locale];return <><LocalizedProductFinder locale={locale} /><section className="container intl-home-guides"><h2 className="section-title">{t.homeTitle}</h2><p>{t.intro}</p><nav className="intl-section-nav" aria-label={t.title}><ShoppingLinks locale={locale} /><a href="#traveler-products">{t.products}</a><Link href={`/${locale}/guide/incheon-duty-free-pickup`}>{t.pickup}</Link><Link href={`/${locale}/compare`}>{t.compare}</Link></nav><section className="intl-note"><h2>{t.eligibleTitle}</h2><p>{t.eligible}</p><a href={locale==="ja"?"https://www.shilladfs.com/comm/kr/ja/faqList":internationalSources.shopping} target="_blank" rel="noreferrer">{t.source}{locale==="zh"?"（英文）":""}</a></section><KoreaShoppingStart locale={locale} context="home"/><section className="intl-guide-section"><h2 className="section-title">{t.before}</h2><ol>{t.checks.map(text=><li key={text}>{text}</li>)}</ol><p>{t.operator}</p></section><p className="section-copy">{t.checked}: {INTERNATIONAL_UPDATED}</p></section></>;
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
