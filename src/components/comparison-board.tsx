"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "./app-link";
import { SafeProductImage } from "./product-image";
import { useObservationClock } from "./use-observation-clock";
import { categories, formatKrw, getStoreById } from "@/lib/site-data";
import { formatObservationTime } from "@/lib/observation-policy.mjs";
import type { ComparisonData } from "@/lib/comparison-data";
import { filteredRows, quoteRows, type BoardRow } from "@/lib/compare-board";
import { ComparisonGuides } from "./comparison-guides";
import { trackEvent } from "@/lib/analytics";
import styles from "./comparison-board.module.css";

function ProductRow({ item, rank }: { item: BoardRow; rank?: number }) {
  return <li className={styles.entry} data-compare-section="budget">
    <Link className={styles.row} href={"/product/" + item.slug}>
      <span className={styles.thumb}>
        <SafeProductImage key={item.image} src={item.image} categorySlug={item.category} alt="" />
      </span>
      <span className={styles.name}>
        <strong>{rank && <span className={styles.rank}>{rank}위 </span>}{item.name}</strong>
        <span className={styles.details}>{item.quotes.map(q =>
          <span key={q.storeId}>{getStoreById(q.storeId)?.shortName} {formatKrw(q.krwPrice)}{" "}
            <time dateTime={q.observedAt}>{formatObservationTime(q.observedAt).slice(5)}</time></span>
        )}</span>
      </span>
      <span className={styles.amount}>
        <strong>{formatKrw(item.price)}</strong>
        <span>{item.difference === null ? "1곳 확인" : item.difference === 0 ? "동일 가격" : formatKrw(item.difference) + " 차이"}</span>
        {item.tenMl && <small>10ml당 {formatKrw(item.tenMl)}</small>}
      </span>
      <ChevronRight size={18} aria-hidden />
    </Link>
  </li>;
}

function PriceList({ rows, demandAt, now }: { rows: BoardRow[]; demandAt: string | null; now: number }) {
  const [budget, setBudget] = useState(0);
  const [category, setCategory] = useState("");
  const [multiple, setMultiple] = useState(false);
  const [order, setOrder] = useState("popular");
  const [limit, setLimit] = useState(6);
  const age = now - Date.parse(demandAt ?? "");
  const ranked = age >= 0 && age < 48 * 3600000 && rows.some(row => row.count > 0);
  const sort = !ranked && order === "popular" ? "price" : order;
  const matches = filteredRows(rows, category, budget, multiple, sort);
  function filter(action: string, value: string | number | boolean) {
    setLimit(6);
    trackEvent("category_filter_apply", { source_page: "price_compare", filter_type: action, filter_value: value });
  }
  return <section className={styles.panel} aria-labelledby="compare-list" id="prices">
    <div className={styles.heading}>
      <h2 id="compare-list">예산별 면세 가격</h2>
      <span aria-live="polite">{matches.length}개 상품</span>
    </div>
    <div className={styles.filters}>
      <div className={styles.budget} role="group" aria-label="상품당 예산">
        {[0, 5, 10, 20].map(ten => <button type="button" key={ten} aria-pressed={budget === ten * 10000}
          onClick={() => { setBudget(ten * 10000); filter("budget_krw", ten * 10000); }}>
          {ten ? ten + "만원 이하" : "전체"}
        </button>)}
      </div>
      <div className={styles.controls}>
        <select aria-label="상품군" value={category} onChange={e => { setCategory(e.target.value); filter("category", e.target.value || "all"); }}>
          <option value="">전체 상품군</option>
          {categories.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
        </select>
        <select aria-label="가격 정렬" value={sort} onChange={e => { setOrder(e.target.value); filter("order", e.target.value); }}>
          {ranked && <option value="popular">검색 인기순</option>}
          <option value="price">낮은 가격순</option>
          <option value="gap">가격 차이순</option>
        </select>
        <label><input type="checkbox" checked={multiple} onChange={e => { setMultiple(e.target.checked); filter("multiple_stores", e.target.checked); }} />
          2곳 이상 비교</label>
      </div>
    </div>
    <details className={styles.terms}>
      <summary>72시간 내 확인가 · 비교 기준 보기</summary>
      <p className={styles.hint}>로그인 전 표시가를 한국 시간으로 기록합니다. 같은 상품의 확인 시각이 24시간 이내인 면세점끼리 비교합니다. 재고와 회원 혜택은 공식몰에서 확인하세요.</p>
      {sort === "popular" && demandAt && <p className={styles.hint}>
        {formatObservationTime(demandAt).slice(5)} 기준 7일간 면세모아에서 검색된 횟수가 많은 순서입니다. 같은 탭에서 같은 날 같은 상품을 여러 번 검색해도 한 건으로 셉니다. 동률이면 가격이 낮은 상품부터 표시합니다.
      </p>}
    </details>
    {matches.length ? <>
      <ol className={styles.list}>{matches.slice(0, limit).map(item =>
        <ProductRow key={item.id} item={item} rank={sort === "popular" && item.count > 0 ? 1 + matches.findIndex(r => r.count === item.count) : undefined} />
      )}</ol>
      {matches.length > limit && <button className={styles.more} type="button" onClick={() => setLimit(limit + 6)}>
        {Math.min(6, matches.length - limit)}개 더 보기 <ChevronDown size={17} aria-hidden /></button>}
    </> : <div className={styles.empty}>
      {rows.length ? <><p>선택한 조건에 맞는 최근 가격이 없습니다.</p>
        <button type="button" onClick={() => { setCategory(""); setBudget(0); setMultiple(false); filter("reset", true); }}>조건 초기화</button></>
        : <p>최근 72시간 안에 확인한 가격이 없습니다. 위 검색창에서 상품명으로 공식 판매처를 찾아보세요.</p>}
    </div>}
  </section>;
}

export function ComparisonBoard({ initial, builtAt }: { initial: ComparisonData; builtAt: number }) {
  const now = useObservationClock(builtAt);
  const [data, setData] = useState(initial);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await fetch("/api/comparison-prices", { signal: controller.signal });
        if (!response.ok) throw new Error("No comparison data");
        const next: ComparisonData = await response.json();
        if (!Array.isArray(next.rows)) throw new Error("Invalid comparison data");
        if (!controller.signal.aborted) { setData(next); setFailed(false); }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        pending = false;
      }
    }
    refresh();
    const interval = setInterval(refresh, 300000);
    document.addEventListener("visibilitychange", refresh);
    return () => { controller.abort(); clearInterval(interval); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const rows = useMemo(() => quoteRows(data.rows, now), [data.rows, now]);
  return <div className={styles.board}>
    {failed && <p role="status" className={styles.hint}>가격을 새로 불러오지 못했습니다. 저장된 가격의 확인 시각을 확인하세요.</p>}
    <PriceList rows={rows} now={now} demandAt={data.demandAt} />
    <ComparisonGuides rows={rows} now={now} />
  </div>;
}
