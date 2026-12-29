import { AdBanner } from "@/components/ad-banner";
import { BusanStationStop } from "@/components/busan-station-stop";
import { BusanCatalogLink, ShoppingNextSteps } from "@/components/shopping-actions";
import { GimhaePickupGuide } from "@/components/gimhae-pickup-guide";
import { busanCopy, busanSources, stationStatusCheckedAt } from "@/lib/busan-guides";
import { localizedMetadata, shoppingPaths } from "@/lib/international";
import type { ShoppingLocale } from "@/lib/shopping-guides";

type Topic = "station" | "airport";
export function busanMetadata(locale: ShoppingLocale, topic: Topic) {
  const t = busanCopy[locale];
  return localizedMetadata(locale, t[topic], topic === "station" ? t.stationDesc : t.airportDesc, "/" + locale + shoppingPaths[topic]);
}

export function BusanGuide({locale, topic}: {locale: ShoppingLocale; topic: Topic}) {
  if (locale === "ja" && topic === "airport") return <GimhaePickupGuide />;
  const t = busanCopy[locale];
  const station = topic === "station";
  const columns = station ? t.labels : t.cols;
  const rows = station ? t.goods.map(row => [...row, t.unknown]) : t.rows;
  const checkedAt = station ? stationStatusCheckedAt : "2026-11-05";
  const catalogLink = <BusanCatalogLink locale={locale}>{t.compare}</BusanCatalogLink>;
  const sources = station ? [["Visit Busan", busanSources.visit]]
    : [["Korea Airports Corporation", busanSources.airport], ["Shilla · FAQ", busanSources.shillaTime],
      ["Shilla · Pickup", busanSources.shilla], ["Lotte · Pickup", busanSources.lotte]];
  return <article className="page-section"><div className="container intl-reading shopping-guide">
    <h1 className="page-title">{t[topic]}</h1>
    <h2>{station ? t.stationQ : t.airportQ}</h2>
    {station ? <BusanStationStop locale={locale} source="shopping_guide"/> : <>
      <p>{t.flight}</p>
      <nav className="intl-section-nav">{catalogLink}</nav>
    </>}
    <table><thead><tr>{columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{rows.map(([name,detail,note]) => <tr key={name}><th scope="row">{name}</th><td>{detail}</td><td>{note}</td></tr>)}</tbody></table>
    <AdBanner placement="results"/>
    <p>{station ? t.stock : t.distinction}</p>
    <p>{t.sources} · <time dateTime={checkedAt}>{checkedAt}</time></p>
    <ul>{sources.map(([label,url]) =>
        <li key={url}><a href={url}>{label}</a></li>)}</ul>
  <ShoppingNextSteps locale={locale}/></div></article>;
}
