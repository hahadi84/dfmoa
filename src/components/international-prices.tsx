"use client";

import { useState } from "react";
import { market, marketStores } from "@/lib/international-copy";
import { getPriceDisplay } from "@/lib/price-display";
import { formatKrw, formatUsd, stores } from "@/lib/site-data";
import type { LiveOffer } from "@/lib/search-types";
import type { ShoppingLocale } from "@/lib/shopping-guides";
import { trackEvent } from "@/lib/analytics";
import rate from "../../data/content/yen-rate.json";

export function PriceTime({ offer }: { offer: LiveOffer }) {
  return <time dateTime={offer.observedAt}>{offer.updatedAt} KST</time>;
}

export function CurrencyPicker({ locale, value, change }: {
  locale: ShoppingLocale; value: string; change: (value: string) => void;
}) {
  const t = market[locale];
  return <label>{t.currency}
    <select value={value} onChange={e => change(e.target.value)}>
      <option value="KRW">{t.krw}</option>
      <option value="USD">{t.usd}</option>
      <option value="JPY">{t.jpy}</option>
    </select>
  </label>;
}

export function RateNote({ locale }: { locale: ShoppingLocale }) {
  return <p className="section-copy">{market[locale].fx} 1 JPY = {rate.rate} KRW · {rate.date} · ECB / Frankfurter</p>;
}

export function amount(offer: LiveOffer, currency: string, locale: ShoppingLocale) {
  if (currency === "JPY") return market[locale].approx + "¥" + Math.round(offer.krwPrice / rate.rate).toLocaleString("en-US");
  if (currency === "USD") return offer.usdPrice > 0 ? formatUsd(offer.usdPrice) : "—";
  return formatKrw(offer.krwPrice);
}

export function InternationalPrices({ locale, slug, offers, unavailable, detail = false }: {
  locale: ShoppingLocale; slug: string; offers: LiveOffer[]; unavailable?: boolean; detail?: boolean;
}) {
  const [currency, setCurrency] = useState("KRW");
  const t = market[locale];
  const sellers = marketStores(locale);
  const { storeCount, representative } = getPriceDisplay(offers);
  const highest = offers.at(-1);

  function price(offer: LiveOffer, label: string, single = false) {
    const seller = sellers[offer.storeId].name;
    return <div className={single ? "metric-card price-range-single" : "metric-card"}>
      <p className="metric-title">{single && seller + " · "}{label}</p>
      <p className="metric-value">{formatKrw(offer.krwPrice)}</p>
      <p className="metric-copy">{!single && seller + " · "}{offer.usdPrice > 0 && formatUsd(offer.usdPrice) + " · "}<PriceTime offer={offer}/></p>
      {offer.manufacturerRef && <p className="metric-copy">{t.reference} {offer.manufacturerRef}</p>}
      {offer.conditionalPriceKrw && <p className="metric-copy">{t.member} · {formatKrw(offer.conditionalPriceKrw)}</p>}
    </div>;
  }

  return <section id="public-prices" className="surface-card intl-prices">
    <h2 className="card-title">{t.current}</h2>
    <p className="section-copy">{t.notice}</p>
    {unavailable && <p className="intl-warning" role="status">{t.failure}</p>}
    {!storeCount && <p className="intl-missing">{t.noPrice}</p>}
    {storeCount === 1 && price(representative, t.observed, true)}
    {storeCount > 1 && highest && <div className="price-range-grid">
      {price(representative, t.lowest)}
      {price(highest, t.highest)}
      <div className="metric-card">
        <p className="metric-title">{t.spread}</p>
        <p className="metric-value">{formatKrw(highest.krwPrice - representative.krwPrice)}</p>
        <p className="metric-copy">{storeCount} {t.stores}</p>
      </div>
    </div>}
    {detail && storeCount > 0 && <div className="intl-filters">
      <CurrencyPicker locale={locale} value={currency} change={setCurrency}/>
      {currency === "JPY" && <RateNote locale={locale}/>}
    </div>}
    <div className="source-price-panel"><div className="source-price-grid">
      {[...stores].sort((a, b) => Number(offers.some(row => row.storeId === b.id)) - Number(offers.some(row => row.storeId === a.id))).map(({id}) => {
        const offer = storeCount === 1 && representative.storeId === id ? representative : offers.find(row => row.storeId === id);
        const store = sellers[id];
        const original = offer?.sourceUrl;
        const language = locale === "ja" && "language" in store ? "（" + store.language + "）" : "";
        return <article className="source-price-card" key={id} data-priced={offer ? "true" : undefined}>
          <h3 className="source-price-head">{store.name}</h3>
          <div className="source-price-value">
            {offer ? <><strong>{amount(offer, currency, locale)}</strong><span><PriceTime offer={offer}/></span></> : <span>{t.unavailable}</span>}
          </div>
          <a className="source-price-cta" href={original || store.url} target="_blank" rel="noreferrer"
            onClick={() => trackEvent("outbound_click_store", { store: id, product_slug: slug, price_krw: offer?.krwPrice ?? 0,
              source_status: original ? "collected_price_source" : locale === "en" ? "english_storefront_link" : "localized_storefront_link",
              language: locale === "zh" ? "zh-Hans" : locale })}>
            {original ? t.source : t.visit + language}
          </a>
        </article>;
      })}
    </div></div>
  </section>;
}
