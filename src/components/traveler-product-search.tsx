"use client";

import { ArrowRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ShoppingActionLink } from "./shopping-actions";
import { SafeProductImage } from "./product-image";
import { FavoriteButton } from "./product-actions";
import { InternationalPrices, PriceTime } from "./international-prices";
import { market } from "@/lib/international-copy";
import { localizedProductPath, productName } from "@/lib/international-products";
import { internationalProductIds } from "@/lib/international";
import { formatKrw, products, type Product } from "@/lib/site-data";
import { searchTravelProducts } from "@/lib/traveler-search";
import { getPriceDisplay } from "@/lib/price-display";
import { trackEvent } from "@/lib/analytics";
import type { LiveOffer } from "@/lib/search-types";
import type { ShoppingLocale } from "@/lib/shopping-guides";

const shortcuts = ["p29", "p17", "p20"].map(id => products.find(p => p.id === id)!);

export type PriceLookup = (id: string) => { offers: LiveOffer[]; productImageUrl?: string; unavailable?: boolean };

export function TravelerProductSearch({ locale, lookup, onResults }: {
  locale: ShoppingLocale; lookup: PriceLookup; onResults: (ids: string[]) => void;
}) {
  const t = market[locale];
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Product[]>();
  const field = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => searchTravelProducts(query, products), [query]);
  const suggestions = matches.slice(0, 6);
  const show = open && Boolean(query.trim());
  const dropdown = show && suggestions.length > 0;

  useEffect(() => {
    if (results) return;
    const timer = window.setTimeout(() => onResults(dropdown ? matches.slice(0, 6).map(row => row.id) : []), 300);
    return () => window.clearTimeout(timer);
  }, [dropdown, matches, onResults, results]);

  function submit(selected?: Product) {
    const rows = selected ? [selected] : matches;
    if (selected) setQuery(productName(selected, locale));
    setResults(rows);
    setOpen(false);
    setActive(-1);
    onResults(rows.filter(row => internationalProductIds.includes(row.id) || rows.length === 1).map(p => p.id));
    field.current?.blur();
    trackEvent("search_submit", { language: locale, source_page: "traveler_home_search", product_slug: selected?.slug });
  }

  function clear() {
    setQuery("");
    setResults(undefined);
    onResults([]);
    setActive(-1);
    field.current?.focus();
  }

  return <>
    <section className="home-search" id="find">
      <div className="home-search-copy">
        <h1>{t.title}</h1><p>{t.subtitle}</p>
        <form role="search" className="search-form" onSubmit={event => {
          event.preventDefault();
          if (query.trim()) submit(suggestions[active]);
          else field.current?.focus();
        }} onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}>
          <Search className="search-symbol" size={22} aria-hidden/>
          <div className="search-combobox">
            <input id="traveler-product-search" ref={field} className="search-input" type="search"
              aria-label={t.placeholder} autoComplete="off" role="combobox" aria-autocomplete="list"
              aria-controls={dropdown ? "traveler-options" : undefined} aria-expanded={dropdown}
              aria-activedescendant={dropdown && suggestions[active] ? "match-" + active : undefined}
              placeholder={t.placeholder} value={query}
              onChange={event => {
                setQuery(event.target.value);
                setActive(-1);
                setOpen(true);
                if (results) { setResults(undefined); onResults([]); }
              }}
              onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
              onKeyDown={event => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "Escape") {
                  event.preventDefault();
                  setOpen(false);
                  setActive(-1);
                }
                if (suggestions.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                  event.preventDefault();
                  const next = event.key === "ArrowDown" ? (active + 1) % suggestions.length :
                    active <= 0 ? suggestions.length - 1 : active - 1;
                  setActive(next);
                  setOpen(true);
                  document.getElementById("match-" + next)?.scrollIntoView({ block: "nearest" });
                }
              }}/>
          </div>
          {dropdown && <div className="search-suggestion-list" role="listbox" id="traveler-options">
            {suggestions.map((product, index) => {
              const suggestion = lookup(product.id);
              const { storeCount, representative } = getPriceDisplay(suggestion.offers);
              return <button key={product.id} type="button" id={"match-" + index} role="option"
                className={index === active ? "is-active" : ""} aria-selected={active === index}
                onMouseDown={event => event.preventDefault()} onClick={() => submit(product)}>
                <strong>{productName(product, locale)}</strong>
                <span>{representative ? <>{formatKrw(representative.krwPrice)} · {storeCount === 1 ? t.single : storeCount + " " + t.stores} · <PriceTime offer={representative}/></> : t.unavailable}{suggestion.unavailable && " · " + t.failure}</span>
              </button>;
            })}
          </div>}
          <button className="search-button" type="submit">{t.search}</button>
        </form>
        {show && !dropdown && <div role="status" className="intl-empty">{t.empty}</div>}
        <div className="home-shortcuts">
          {shortcuts.map((product, index) => <ShoppingActionLink key={product.id} locale={locale}
            source="traveler_home_search" kind="product" product={product.slug}
            href={localizedProductPath(product, locale)}>{t.shortcuts[index]}</ShoppingActionLink>)}
        </div>
      </div>
    </section>
    {results && <section className="home-section search-results-page intl-results">
      <div className="home-section-head">
        <h2 role="status">{t.results} ({results.length})</h2>
        <button type="button" className="intl-clear" onClick={clear}><X size={18} aria-hidden/>{t.clear}</button>
      </div>
      {!results.length && <p>{t.empty}</p>}
      {results.map(product => {
        const { offers, productImageUrl, unavailable } = lookup(product.id);
        const name = productName(product, locale);
        const { representative } = getPriceDisplay(offers);
        return <div key={product.id} className="search-match">
          <ShoppingActionLink locale={locale} source="traveler_home_search" kind="product"
            product={product.slug} href={localizedProductPath(product, locale)}>
            <SafeProductImage src={productImageUrl ?? representative?.imageUrl} alt="" categorySlug={product.categorySlug}/>
            <span><strong>{name}</strong>
              {results.length > 1 && representative && <span>{formatKrw(representative.krwPrice)} · <PriceTime offer={representative}/></span>}
              <span>{internationalProductIds.includes(product.id) ? t.detail : t.korean}<ArrowRight size={16} aria-hidden/></span>
            </span>
          </ShoppingActionLink>
          <FavoriteButton product={product} sourcePage="search" labels={{name, add:t.add, remove:t.remove}}/>
          {results.length > 1 && unavailable && <small>{t.failure}</small>}
        </div>;
      })}
      {results.length === 1 && <InternationalPrices key={results[0].id} slug={results[0].slug}
        locale={locale} {...lookup(results[0].id)}/>}
    </section>}
  </>;
}
