"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { trackEvent } from "@/lib/analytics";
import { findKnownProduct } from "@/lib/catalog-query";
import { recordBrowserSearchDemand } from "@/lib/record-search-demand";
import { needsNewAdDocument } from "@/lib/adsense-browser";
import { getSearchSuggestions, type SearchSuggestion } from "@/lib/search-suggestions";
import { SuggestionAvailability } from "./suggestion-availability";

type SearchFormProps = {
  defaultValue?: string;
  compact?: boolean;
  productLinkSource?: "price_compare" | "search";
};

function getSuggestionMeta(suggestion: SearchSuggestion) {
  if (suggestion.type === "product") {
    return [suggestion.brand, suggestion.volume, suggestion.category].filter(Boolean).join(" · ");
  }

  if (suggestion.type === "brand") {
    return "브랜드";
  }

  if (suggestion.type === "category") {
    return "카테고리";
  }

  return "인기 검색어";
}

export function SearchForm({ defaultValue = "", compact = false, productLinkSource }: SearchFormProps) {
  const router = useRouter();
  const inputId = useId();
  const listboxId = `${inputId}-suggestions`;
  const [inputState, setInputState] = useState({ defaultValue, value: defaultValue });
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !formRef.current?.contains(event.target)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside);
    };
  }, [isOpen]);
  const query = inputState.defaultValue === defaultValue ? inputState.value : defaultValue;
  const suggestions = useMemo(() => getSearchSuggestions(query), [query]);
  const activeSuggestion = isOpen && activeIndex >= 0 ? suggestions[activeIndex] : undefined;

  useEffect(() => {
    if (!activeSuggestion) return;
    const option = document.getElementById(`${listboxId}-${activeIndex}`);
    const list = option?.parentElement;
    if (!option || !list) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
    }
  }, [activeIndex, activeSuggestion, listboxId]);

  function updateQuery(value: string) {
    setInputState({ defaultValue, value });
  }

  function navigate(href: string) {
    window.__dfmoaHomeExplore?.(href);
    if (needsNewAdDocument(new URL(href, window.location.href).pathname)) window.location.assign(href);
    else router.push(href);
  }

  function goToSearch(value: string, suggestion?: SearchSuggestion) {
    const nextQuery = value.trim();

    if (!nextQuery) {
      return;
    }

    if (suggestion) {
      trackEvent("search_suggestion_select", {
        suggestion_type: suggestion.type,
        product_id: suggestion.productId,
        suggestion_slug: suggestion.slug,
      });
      if ((suggestion.type === "brand" || suggestion.type === "category") && suggestion.slug) {
        setIsOpen(false);
        navigate(`/${suggestion.type}/${suggestion.slug}`);
        return;
      }
      if (productLinkSource && suggestion.type === "product" && suggestion.slug) {
        // Direct navigation skips the search page's demand recording effect.
        if (productLinkSource === "search") recordBrowserSearchDemand(nextQuery);
        trackEvent("shopping_product_open", {
          language: "ko", source_page: productLinkSource, placement: "autocomplete",
          product_id: suggestion.productId, product_slug: suggestion.slug,
        });
        setIsOpen(false);
        navigate(`/product/${suggestion.slug}`);
        return;
      }
    }

    const product = findKnownProduct(nextQuery);
    trackEvent("search_submit", {
      product_id: product?.id, product_slug: product?.slug,
      match_type: product ? "exact" : "other", language: "ko",
    });

    navigate(`/search?q=${encodeURIComponent(nextQuery)}`);
    setIsOpen(false);
  }

  return (
    <form
      ref={formRef}
      action="/search"
      className={`search-form${compact ? " is-compact" : ""}`}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        goToSearch(activeSuggestion?.value ?? query, activeSuggestion);
      }}
    >
      <label className="sr-only" htmlFor={inputId}>
        상품 검색어
      </label>
      <Search className="search-symbol" size={22} aria-hidden />
      <div className="search-combobox">
        <input
          id={inputId}
          className="search-input"
          type="search"
          name="q"
          value={query}
          autoComplete="off"
          placeholder="브랜드, 상품명 또는 용량"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen && suggestions.length > 0}
          aria-controls={isOpen && suggestions.length ? listboxId : undefined}
          aria-activedescendant={activeSuggestion ? `${listboxId}-${activeIndex}` : undefined}
          onChange={(event) => {
            updateQuery(event.target.value);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "Escape" && isOpen) {
              event.preventDefault();
              setIsOpen(false);
              setActiveIndex(-1);
              return;
            }

            if (event.key === "ArrowDown") {
              event.preventDefault();
              setIsOpen(true);
              setActiveIndex((current) => Math.min(current + 1, suggestions.length - 1));
            }

            if (event.key === "ArrowUp") {
              event.preventDefault();
              setIsOpen(true);
              setActiveIndex((current) => current < 0 ? suggestions.length - 1 : current - 1);
            }
          }}
        />

        {isOpen && suggestions.length ? (
          <div id={listboxId} className="search-suggestion-list" role="listbox">
            {suggestions.map((suggestion, index) => (
              <button
                key={`${suggestion.type}-${suggestion.slug ?? suggestion.value}`}
                id={`${listboxId}-${index}`}
                type="button"
                role="option"
                aria-selected={activeIndex === index}
                className={activeIndex === index ? "is-active" : ""}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => goToSearch(suggestion.value, suggestion)}
              >
                <strong>{suggestion.label}</strong>
                <span>
                  {getSuggestionMeta(suggestion)}
                  {suggestion.productId && <> · <SuggestionAvailability id={suggestion.productId} /></>}
                  {productLinkSource && suggestion.type === "product" && suggestion.slug &&
                    (productLinkSource === "search" ? " · 상세 보기" : " · 가격 보기")}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <button className="search-button" type="submit">
        검색
      </button>
    </form>
  );
}
