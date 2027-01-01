"use client";

import { useRef, useState } from "react";
import { ArrowLeftRight, Calculator, ChevronDown, LockKeyhole, Plus, RotateCcw, X } from "lucide-react";
import { checkoutCopy } from "@/lib/checkout-copy";
import { compareCheckoutAmounts, parseCheckoutAmount } from "@/lib/checkout-comparison.mjs";
import { initialPacks, japanTotal } from "@/lib/checkout-tools.mjs";
import { toolsCopy } from "@/lib/checkout-tools-copy";
import { DiscountFields, JapanFields, PackFields } from "./checkout-tools";
import { SerumGuide } from "./serum-guide";
import styles from "./checkout-comparison.module.css";

type Props = { hasPrice: boolean; locale?: keyof typeof checkoutCopy; volume: string; slug: string };
const emptyJapan = { yen: "", rate: "", fee: "" };
const emptyDiscount = { base: "", coupon: "", percent: true, cap: "", points: "", card: "" };

export function CheckoutComparison({ hasPrice, locale = "ko", volume, slug }: Props) {
  const t = checkoutCopy[locale];
  const u = toolsCopy[locale];
  const firstField = useRef<HTMLInputElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const compareButton = useRef<HTMLButtonElement>(null);
  const [amounts, setAmounts] = useState(() => t.stores.map(() => ""));
  const [estimates, setEstimates] = useState(() => t.stores.map(() => false));
  const [mode, setMode] = useState(0);
  const [japan, setJapan] = useState<typeof emptyJapan | null>(null);
  const [selected, setSelected] = useState(0);
  const [discounts, setDiscounts] = useState(() => t.stores.map(() => emptyDiscount));
  const serum = locale === "ko" && slug === "estee-lauder-anr-100ml";
  const packButton = useRef<HTMLButtonElement>(null);
  function startingPacks() {
    const value = initialPacks(volume);
    if (serum) value.b.count = "2";
    return value;
  }
  const [packs, setPacks] = useState(startingPacks);
  // Follow availability until the shopper interacts, then keep their working view stable.
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const open = expanded ?? !hasPrice;
  const entered = amounts.map(parseCheckoutAmount).filter((v): v is number => v !== null && v > 0);
  const bestWon = entered.length ? Math.min(...entered) : null;
  const quote = japanTotal(japan ?? emptyJapan, bestWon);
  const totals = [...amounts, quote.total?.toString() ?? ""];
  const stores = [...t.stores, u.japan];
  const comparison = compareCheckoutAmounts(totals);
  const { invalid, count } = comparison;
  const needsYen = quote.started && quote.total === null;
  const result = needsYen ? null : comparison.result;
  const choices = totals.flatMap((v, i) => {
    const amount = parseCheckoutAmount(v);
    return amount ? [{ label: stores[i], amount }] : [];
  });

  function change(index: number, value: string, estimate = false) {
    setAmounts(previous => previous.map((old, i) => i === index ? value : old));
    setEstimates(previous => previous.map((old, i) => i === index ? estimate : old));
  }

  function won(amount: number) {
    const number = amount > 0 && amount < 0.01 ? "<0.01" : amount.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
    return number + (locale === "en" ? " " : "") + t.unit;
  }

  function reset() {
    setAmounts(t.stores.map(() => ""));
    setEstimates(t.stores.map(() => false));
    setDiscounts(t.stores.map(() => emptyDiscount));
    setSelected(0);
    setJapan(null);
    setPacks(startingPacks());
    setMode(0);
    if (mode === 0) firstField.current?.focus();
    else compareButton.current?.focus();
  }

  function openPacks() {
    setExpanded(true);
    setMode(2);
    requestAnimationFrame(() => {
      packButton.current?.focus({ preventScroll: true });
      packButton.current?.closest("section")?.scrollIntoView({ block: "start" });
    });
  }

  return <>
    {serum && <SerumGuide openPacks={openPacks} />}
    <section id="checkout-comparison" className={styles.panel} aria-labelledby="checkout-toggle" data-nosnippet="">
      <h2 className={styles.heading}>
        <button id="checkout-toggle" className={styles.toggle} type="button"
          aria-expanded={open} aria-controls="checkout-body" onClick={() => setExpanded(!open)}>
          <Calculator size={20} aria-hidden="true" />
          <span>{t.title}{!open && <small className={styles.teaser}>{u.tools}</small>}</span>
          <ChevronDown className={styles.chevron} size={20} aria-hidden="true" />
        </button>
      </h2>
      <div id="checkout-body" hidden={!open}>
        <div className={styles.modes} role="group" aria-label={t.title}>
          {u.modes.map((label, i) => <button type="button" key={label} id={"checkout-mode-" + i}
            ref={i === 0 ? compareButton : i === 2 ? packButton : undefined} aria-pressed={mode === i}
            onClick={() => { setExpanded(true); setMode(i); }}>{label}</button>)}
        </div>
        {mode === 1 ? <DiscountFields locale={locale} won={won} selected={selected} select={setSelected}
          draft={discounts[selected]} change={v => setDiscounts(old => old.map((d, i) => selected === i ? v : d))}
          previous={amounts[selected].trim()} restricted={slug === "bleu-de-chanel-edp-100ml" && selected === 0}
          apply={amount => {
            change(selected, amount.toLocaleString("ko-KR"), true);
            setMode(0);
            compareButton.current?.focus();
          }}/> : mode === 2 ? <PackFields serum={serum} locale={locale} won={won} packs={packs} change={setPacks} choices={choices}/> : <>
          <p id="checkout-hint" className={styles.hint}>{t.hint}</p>
          <div className={styles.layout}>
            <div className={styles.fields} role="group" aria-labelledby="checkout-toggle" aria-describedby="checkout-hint">
              {t.stores.map((store, index) => {
                const id = "checkout-amount-" + index;
                return (
                  <div className={styles.row} key={store}>
                    <label htmlFor={id}>{store}{estimates[index] && <small className={styles.estimate}>{u.estimate}</small>}</label>
                    <div className={styles.money}>
                      <input id={id} ref={index === 0 ? firstField : undefined}
                        type="text" inputMode="numeric" autoComplete="off" enterKeyHint="done"
                        value={amounts[index]} placeholder={t.placeholder}
                        aria-invalid={invalid[index]} aria-describedby={id + (invalid[index] ? "-error" : "-unit")}
                        onFocus={event => {
                          setExpanded(true);
                          event.currentTarget.select();
                        }}
                        onChange={event => change(index, event.currentTarget.value)}
                        onBlur={event => {
                          const value = parseCheckoutAmount(event.currentTarget.value);
                          if (value) change(index, value.toLocaleString("ko-KR"), estimates[index]);
                        }}
                        onKeyDown={event => {
                          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                          event.currentTarget.blur();
                          if (result) summary.current?.scrollIntoView({ block: "nearest" });
                        }} />
                      <span id={id + "-unit"}>{t.unit}</span>
                    </div>
                    {invalid[index] && <p className={styles.error} id={id + "-error"}>{t.invalid}</p>}
                  </div>
                );
              })}
              <div className={styles.japanHead}>
                {japan && <strong>{u.japan}</strong>}
                <button className={styles.addJapan} id="checkout-japan" type="button"
                  aria-expanded={Boolean(japan)} onClick={() => {
                    setExpanded(true);
                    setJapan(japan ? null : emptyJapan);
                  }}>
                  {japan ? <X size={16} aria-hidden="true"/> : <Plus size={16} aria-hidden="true"/>}
                  {japan ? u.remove : u.add}
                </button>
              </div>
              {japan && <JapanFields draft={japan} quote={quote} change={setJapan} locale={locale} won={won}/>}
            </div>
            <div className={styles.summary} ref={summary} role="status" aria-atomic="true">
              {result ? (
                <>
                  <span className={styles.caption}>{!result.gaps.length ? t.equal : result.winners.length > 1 ? t.tied : t.lowest}</span>
                  <strong className={styles.best}>{result.winners.map(i => stores[i]).join(" · ")}</strong>
                  <strong className={styles.total}>{won(result.lowest)}</strong>
                  {result.gaps.length > 0 && (
                    <div className={styles.differences}>
                      <span className={styles.caption}>{t.gap}</span>
                      {result.gaps.map(({ index, gap }) => (
                        <div key={index}><span>{stores[index]}</span><strong>+{won(gap)}</strong></div>
                      ))}
                    </div>
                  )}
                  {quote.yenLimit && bestWon && <div className={styles.limit}>
                    <span>{u.limit}</span>
                    <strong>{quote.yenLimit.toLocaleString("ko-KR")}{locale === "en" ? " " : ""}{u.jpy}</strong>
                    <span className={styles.caption}>{u.benchmark} · {won(bestWon)}</span>
                  </div>}
                  {(quote.total || estimates.some(Boolean)) && <p className={styles.help}>{u.totalNote}</p>}
                </>
              ) : quote.range ? <strong className={styles.error}>{u.range}</strong>
                : invalid.includes(true) || Object.values(quote.invalid).some(Boolean) ? (
                <strong className={styles.error}>{t.error}</strong>
              ) : needsYen ? <strong>{u.missingFx}</strong> : count === 1 && quote.total ? (
                <><span>{u.fx}</span><strong className={styles.total}>{won(quote.total)}</strong><span>{t.next}</span></>
              ) : (
                <div className={styles.empty}>
                  <ArrowLeftRight size={24} aria-hidden="true" />
                  <strong>{count ? t.next : t.start}</strong>
                  <span>{t.guide}</span>
                </div>
              )}
            </div>
          </div>
        </>}
        <div className={styles.footer}>
          <p><LockKeyhole size={14} aria-hidden="true" />{t.privacy}</p>
          <button type="button" onClick={reset}>
            <RotateCcw size={15} aria-hidden="true" />{t.clear}
          </button>
        </div>
      </div>
    </section>
  </>;
}
