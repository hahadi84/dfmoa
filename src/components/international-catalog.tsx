"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { SafeProductImage } from "./product-image";
import { HomePriceShelf } from "./home-prices";
import { FavoriteButton, useFavoriteProducts, useRecentProducts } from "./product-actions";
import { TravelerProductSearch, type PriceLookup } from "./traveler-product-search";
import { ShoppingActionLink } from "./shopping-actions";
import { amount, CurrencyPicker, PriceTime, RateNote } from "./international-prices";
import { useObservationClock } from "./use-observation-clock";
import { usePriceCollections } from "./use-collected-prices";
import { localizedProductPath, productName } from "@/lib/international-products";
import { market, marketStores } from "@/lib/international-copy";
import { getPriceDisplay } from "@/lib/price-display";
import { recentOffers } from "@/lib/recent-offers";
import { products, type Product } from "@/lib/site-data";
import type { EnglishCatalogItem } from "@/lib/international-catalog";
import type { LowestPriceSummary } from "@/lib/snapshot-summaries";
import type { ShoppingLocale } from "@/lib/shopping-guides";

const byId = new Map(products.map(product => [product.id, product]));
const pageSize = 6;

function Saved({ locale }: { locale: ShoppingLocale }) {
  const t = market[locale];
  const favorites = useFavoriteProducts();
  const recent = useRecentProducts();
  function list(title: string, entries: {productId: string}[]) {
    const rows = entries.map(row => byId.get(row.productId)).filter((p): p is Product => Boolean(p));
    return rows.length > 0 && <section><h2>{title}</h2><ul>
      {rows.map(p => <li key={p.id}><ShoppingActionLink locale={locale} kind="product"
        product={p.slug} source="home_history" href={localizedProductPath(p, locale)}>{productName(p, locale)}</ShoppingActionLink></li>)}
    </ul></section>;
  }
  return <aside className="home-history" id="saved" aria-label={t.saved}>
    {list(t.saved, favorites)}
    {!favorites.length && <p className="intl-no-saved"><Star size={18} aria-hidden/>{t.noSaved}</p>}
    {list(t.history, recent.slice(0, 3))}
  </aside>;
}

export function InternationalCatalog({ items, shelf, ranked, initialTime, locale }: {
  items: EnglishCatalogItem[]; shelf: LowestPriceSummary[]; ranked: boolean; initialTime: number; locale: ShoppingLocale;
}) {
  const t = market[locale];
  const [category, setCategory] = useState("all");
  const [currency, setCurrency] = useState("KRW");
  const [page, setPage] = useState(0);
  const [matches, setMatches] = useState<string[]>([]);
  const [inView, setInView] = useState(false);
  const catalog = useRef<HTMLElement>(null);
  const anchor = locale === "en" ? "english-products" : "traveler-products";
  const visible = useMemo(() => items.filter(item => category === "all" || item.category === category), [category, items]);
  const pages = Math.ceil(visible.length / pageSize);
  const slice = useMemo(() => visible.slice(page * pageSize, (page + 1) * pageSize), [visible, page]);
  const now = useObservationClock(initialTime);

  useEffect(() => {
    const node = catalog.current;
    if (!node || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "200px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Share one collection per SKU across the shelf, search results and the visible catalogue page.
  const shelfIds = useMemo(() => shelf.map(item => item.product.id), [shelf]);
  const collections = usePriceCollections(shelfIds);
  const extraIds = useMemo(() => Array.from(new Set([
    ...matches, ...(inView ? slice.map(item => item.id) : []),
  ])).filter(id => !shelfIds.includes(id)), [matches, shelfIds, inView, slice]);
  const extras = usePriceCollections(extraIds);
  const lookup: PriceLookup = id => {
    const loaded = collections[id] ?? extras[id];
    const item = items.find(item => item.id === id);
    const rows = loaded?.result?.offers ?? item?.offers ?? [];
    const productImageUrl = loaded?.result?.productImageUrl ?? item?.productImageUrl;
    return { offers: recentOffers(id, rows, now), productImageUrl, unavailable: loaded?.unavailable };
  };

  return <div className="airport-home intl-home"><div className="container">
    <TravelerProductSearch locale={locale} lookup={lookup} onResults={setMatches}/>
    {shelf.length > 0 && <HomePriceShelf items={shelf} ranked={ranked} now={now} collections={collections} locale={locale}/>}
    <Saved locale={locale}/>
    <section className="home-section intl-catalog" ref={catalog} aria-labelledby={anchor}>
      <div className="home-section-head">
        <h2 id={anchor}>{t.products}</h2>
        <div className="intl-filters">
          <label>{t.category}<select value={category} onChange={e => { setCategory(e.target.value); setPage(0); }}>
            <option value="all">{t.all}</option>
            {Array.from(new Set(items.map(item => item.category))).map(key =>
              <option key={key} value={key}>{t.categories[key]}</option>)}
          </select></label>
          <CurrencyPicker locale={locale} value={currency} change={setCurrency}/>
        </div>
      </div>
      <p className="section-copy">{t.notice}</p>
      {currency === "JPY" && <RateNote locale={locale}/>}
      <div className="intl-catalog-grid">
        {slice.map(item => {
          const product = byId.get(item.id)!;
          const name = productName(product, locale);
          const { offers, productImageUrl, unavailable } = lookup(item.id);
          const { representative: offer } = getPriceDisplay(offers);
          return <article key={item.id}>
            <ShoppingActionLink locale={locale} source="traveler_catalog" kind="product" product={item.slug} href={localizedProductPath(product, locale)}>
              <SafeProductImage src={productImageUrl ?? offer?.imageUrl} alt="" categorySlug={item.category}/>
              <div><h3>{name}</h3>
                {offer ? <><strong>{amount(offer, currency, locale)}</strong>
                  <small>{marketStores(locale)[offer.storeId].name} · <PriceTime offer={offer}/></small></> :
                  <small>{t.unavailable}</small>}
                {unavailable && <small>{t.failure}</small>}
              </div>
            </ShoppingActionLink>
            <FavoriteButton product={product} sourcePage="home" labels={{ name, add: t.add, remove: t.remove }}/>
          </article>;
        })}
      </div>
      {pages > 1 && <div className="intl-pager">
        <button type="button" disabled={!page} aria-label={locale === "ja" ? "前へ" : locale === "zh" ? "上一页" : "Previous"} onClick={() => setPage(page - 1)}><ChevronLeft size={18}/></button>
        <span aria-live="polite">{page + 1} / {pages}</span>
        <button type="button" disabled={page + 1 === pages} aria-label={locale === "ja" ? "次へ" : locale === "zh" ? "下一页" : "Next"} onClick={() => setPage(page + 1)}><ChevronRight size={18}/></button>
      </div>}
      <details className="intl-directory">
        <summary>{t.expand} ({items.length})</summary>
        <ul>{items.map(item => <li key={item.id}><ShoppingActionLink locale={locale} source="traveler_catalog"
          kind="product" product={item.slug} href={localizedProductPath(item, locale)}>
          {productName(byId.get(item.id)!, locale)}
        </ShoppingActionLink></li>)}</ul>
      </details>
    </section>
  </div></div>;
}
