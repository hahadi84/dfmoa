import { englishStores } from "@/lib/international";
import type { EnglishCatalogItem } from "@/lib/international-catalog";
import { whiskyCopy, type WhiskyLocale } from "@/lib/international-whisky";
import { formatObservationTime, observationState } from "@/lib/observation-policy.mjs";
import { travelerCopy } from "@/lib/traveler-locales";
import { jejuWhiskyCatalogue, royalSaluteLotte } from "@/lib/whisky-comparison-sources";
import reviewedPrices from "../../data/reviewed-product-prices.json";
import { market } from "@/lib/international-copy";
import styles from "./product-price-comparison.module.css";

export function InternationalWhiskyProduct({ item, locale }: { item: EnglishCatalogItem; locale: WhiskyLocale }) {
  const copy = whiskyCopy[locale];
  const stores = locale === "en" ? englishStores : travelerCopy[locale].stores;
  const prices = item.offers.map(offer => ({
    seller: stores[offer.storeId].name, krw: offer.krwPrice, usd: offer.usdPrice || null, at: offer.observedAt, source: offer.sourceUrl,
  }));
  const lotte = item.id === "p29" ? royalSaluteLotte : item.id === "p25" ? reviewedPrices.p25
    .filter(row => row.store === "lotte" && row.retailerProductId === "20000842405")
    .sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt))[0] : undefined;
  if (lotte && observationState(lotte.checkedAt) === "recent" && !item.offers.some(offer => offer.storeId === "lotte")) prices.push({ seller: stores.lotte.name, krw: lotte.priceKrw, usd: lotte.priceUsd, at: lotte.checkedAt, source: lotte.url });
  const onboard = item.id === "p25" || item.id === "p26" || item.id === "p29" ? jejuWhiskyCatalogue[item.id] : undefined;
  const amounts = (krw: number, usd: number | null) => <>
    <strong>₩{krw.toLocaleString(locale)}</strong>
    {usd != null && <span>US${usd.toFixed(2)}</span>}
  </>;
  return <section id="purchase-comparison" className={styles.comparison} aria-labelledby="whisky-price-heading">
      <h2 id="whisky-price-heading">{copy.prices}</h2>
      <table className={styles.table} aria-labelledby="whisky-price-heading">
        <colgroup><col className={styles.storeCol} /><col className={styles.priceCol} /><col /></colgroup>
        <thead><tr><th scope="col">{copy.seller}</th><th scope="col">{copy.price}</th><th scope="col">{copy.terms}</th></tr></thead>
        <tbody>
          {prices.map(row => <tr key={row.source + row.at}>
            <th scope="row"><a href={row.source} rel="noreferrer" target="_blank">{row.seller}</a>{row.at === lotte?.checkedAt && <small>{market[locale].review}</small>}</th>
            <td>{amounts(row.krw, row.usd)}{row.at && <time dateTime={row.at}>{formatObservationTime(row.at)} KST</time>}</td>
            <td>{copy.online}</td>
          </tr>)}
          {onboard && <tr><th scope="row"><a href={jejuWhiskyCatalogue.url} target="_blank" rel="noreferrer">{copy.airline}</a></th>
            <td>{amounts(onboard.krw, onboard.usd)}<small>{copy.issue}</small></td><td>{copy.cabin}</td></tr>}
        </tbody>
      </table>
      {!prices.length && <p>{copy.empty} <a href={stores.shilla.url}>{stores.shilla.name}</a></p>}
      <p className={styles.footnote}>{copy.basis}</p>
    </section>;
}
