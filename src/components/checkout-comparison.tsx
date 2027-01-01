"use client";

import { useRef, useState } from "react";
import { ArrowLeftRight, Calculator, ChevronDown, LockKeyhole, RotateCcw } from "lucide-react";
import { checkoutCopy } from "@/lib/checkout-copy";
import { compareCheckoutAmounts, parseCheckoutAmount } from "@/lib/checkout-comparison.mjs";
import styles from "./checkout-comparison.module.css";

type Props = { hasPrice: boolean; locale?: keyof typeof checkoutCopy };

export function CheckoutComparison({ hasPrice, locale = "ko" }: Props) {
  const t = checkoutCopy[locale];
  const firstField = useRef<HTMLInputElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const [amounts, setAmounts] = useState(() => t.stores.map(() => ""));
  // Follow availability until the shopper interacts, then keep their working view stable.
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const open = expanded ?? !hasPrice;
  const { invalid, count, result } = compareCheckoutAmounts(amounts);

  function change(index: number, value: string) {
    setAmounts(previous => previous.map((old, i) => i === index ? value : old));
  }

  function won(amount: number) {
    return amount.toLocaleString("ko-KR") + (locale === "en" ? " " : "") + t.unit;
  }

  return (
    <section id="checkout-comparison" className={styles.panel} aria-labelledby="checkout-toggle" data-nosnippet="">
      <h2 className={styles.heading}>
        <button id="checkout-toggle" className={styles.toggle} type="button"
          aria-expanded={open} aria-controls="checkout-body" onClick={() => setExpanded(!open)}>
          <Calculator size={20} aria-hidden="true" />
          {t.title}
          <ChevronDown className={styles.chevron} size={20} aria-hidden="true" />
        </button>
      </h2>
      <div id="checkout-body" hidden={!open}>
        <p id="checkout-hint" className={styles.hint}>{t.hint}</p>
        <div className={styles.layout}>
          <div className={styles.fields} role="group" aria-labelledby="checkout-toggle" aria-describedby="checkout-hint">
            {t.stores.map((store, index) => {
              const id = "checkout-amount-" + index;
              return (
                <div className={styles.row} key={store}>
                  <label htmlFor={id}>{store}</label>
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
                        if (value) change(index, value.toLocaleString("ko-KR"));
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
          </div>
          <div className={styles.summary} ref={summary} role="status" aria-atomic="true">
            {result ? (
              <>
                <span className={styles.caption}>{!result.gaps.length ? t.equal : result.winners.length > 1 ? t.tied : t.lowest}</span>
                <strong className={styles.best}>{result.winners.map(i => t.stores[i]).join(" · ")}</strong>
                <strong className={styles.total}>{won(result.lowest)}</strong>
                {result.gaps.length > 0 && (
                  <div className={styles.differences}>
                    <span className={styles.caption}>{t.gap}</span>
                    {result.gaps.map(({ index, gap }) => (
                      <div key={index}><span>{t.stores[index]}</span><strong>+{won(gap)}</strong></div>
                    ))}
                  </div>
                )}
              </>
            ) : invalid.includes(true) ? (
              <strong className={styles.error}>{t.error}</strong>
            ) : (
              <div className={styles.empty}>
                <ArrowLeftRight size={24} aria-hidden="true" />
                <strong>{count ? t.next : t.start}</strong>
                <span>{t.guide}</span>
              </div>
            )}
          </div>
        </div>
        <div className={styles.footer}>
          <p><LockKeyhole size={14} aria-hidden="true" />{t.privacy}</p>
          <button type="button" disabled={!amounts.some(Boolean)} onClick={() => {
            setAmounts(t.stores.map(() => ""));
            firstField.current?.focus();
          }}>
            <RotateCcw size={15} aria-hidden="true" />{t.clear}
          </button>
        </div>
      </div>
    </section>
  );
}
