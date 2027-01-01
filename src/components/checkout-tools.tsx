import type { ReactNode } from "react";
import { checkoutCopy } from "@/lib/checkout-copy";
import { parseCheckoutAmount } from "@/lib/checkout-comparison.mjs";
import { toolsCopy } from "@/lib/checkout-tools-copy";
import { comparePacks, discountedTotal, initialPacks, japanTotal } from "@/lib/checkout-tools.mjs";
import styles from "./checkout-comparison.module.css";

type Locale = keyof typeof checkoutCopy;
type Format = { locale: Locale; won: (amount: number) => string };
type Japan = Parameters<typeof japanTotal>[0];
type Discount = Parameters<typeof discountedTotal>[0];
type Packs = ReturnType<typeof initialPacks>;

function Field({ id, label, value, unit, set, error, decimal, placeholder = "", extra }: {
  id: string; label: string; value: string; unit: string; set: (v: string) => void;
  error?: string | false; decimal?: boolean; placeholder?: string; extra?: ReactNode;
}) {
  return <div className={styles.row}>
    <label htmlFor={id}>{label}</label>
    <div className={styles.money}>
      <input id={id} type="text" autoComplete="off" inputMode={decimal ? "decimal" : "numeric"}
        enterKeyHint="done" value={value} placeholder={placeholder}
        aria-invalid={Boolean(error)} aria-describedby={id + (error ? "-error" : "-unit")}
        onChange={e => set(e.currentTarget.value)} onFocus={e => e.currentTarget.select()}
        onBlur={() => {
          if (error || decimal) return;
          const digits = value.normalize("NFKC").replace(/^(?:¥|JPY|₩)\s*|\s*(?:円|엔|JPY|원)$/gi, "").replaceAll(",", "").trim();
          if (/^[1-9]\d{3,9}$/.test(digits)) set(Number(digits).toLocaleString("ko-KR"));
        }}
        onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}/>
      <span id={id + "-unit"} className={extra ? styles.visuallyHidden : undefined}>{unit}</span>
      {extra}
    </div>
    {error && <p className={styles.error} id={id + "-error"}>{error}</p>}
  </div>;
}

export function JapanFields({ locale, won, draft, change, quote }: Format & {
  draft: Japan; change: (v: Japan) => void; quote: ReturnType<typeof japanTotal>;
}) {
  const t = checkoutCopy[locale], u = toolsCopy[locale];
  return <div id="checkout-yen" className={styles.extra}>
    <Field id="checkout-yen-price" label={u.yen} unit={u.jpy} value={draft.yen}
      set={yen => change({ ...draft, yen })} error={quote.invalid.yen && u.yenError} placeholder={t.placeholder}/>
    <Field id="checkout-yen-rate" label={u.rate} unit={t.unit} value={draft.rate}
      set={rate => change({ ...draft, rate })} error={quote.invalid.rate && u.rateError} decimal />
    <Field id="checkout-yen-fee" label={u.fee} unit="%" value={draft.fee}
      set={fee => change({ ...draft, fee })} error={quote.invalid.fee && u.pctError} decimal placeholder="0"/>
    {quote.total !== null && <div className={styles.pair}><span>{u.fx}</span><strong>{won(quote.total)}</strong></div>}
    <p className={styles.help}>{u.yenHint}</p>
  </div>;
}

export function DiscountFields({ locale, won, selected, select, draft, change, previous, restricted, apply }: Format & {
  selected: number; select: (i: number) => void; draft: Discount; change: (value: Discount) => void;
  previous: string; restricted: boolean; apply: (value: number) => void;
}) {
  const t = checkoutCopy[locale], u = toolsCopy[locale];
  const { invalid, over, result } = discountedTotal(draft, restricted);
  const update = (patch: Partial<Discount>) => change({ ...draft, ...patch });
  const bad = Object.values(invalid).some(Boolean);
  return <>
    <p className={styles.hint}>{u.grossHint}</p>
    <div className={styles.layout}>
      <div className={styles.fields}>
        <div className={styles.row}>
          <label htmlFor="discount-store">{u.seller}</label>
          <select className={styles.select} id="discount-store" value={selected} onChange={e => select(Number(e.currentTarget.value))}>
            {t.stores.map((store, i) => <option value={i} key={store}>{store}</option>)}
          </select>
        </div>
        <Field id="discount-base" label={u.base} unit={t.unit} value={draft.base}
          set={base => update({ base })} error={invalid.base && t.invalid} placeholder={t.placeholder}/>
        {restricted ? <p className={styles.help}>{u.noCoupon}</p> : <>
          <Field id="discount-coupon" label={u.coupon} unit={draft.percent ? "%" : t.unit}
            decimal={draft.percent} value={draft.coupon} set={coupon => update({ coupon })} placeholder="0"
            error={invalid.coupon && (draft.percent ? u.pctError : u.invalid)} extra={
              <select id="discount-kind" className={styles.kind} aria-label={u.kind}
                value={draft.percent ? "percent" : "fixed"}
                onChange={e => update({ percent: e.target.value === "percent", coupon: "", cap: "" })}>
                <option value="percent">%</option><option value="fixed">{t.unit}</option>
              </select>
            }/>
          {draft.percent && <Field id="discount-cap" label={u.cap} unit={t.unit} value={draft.cap}
            set={cap => update({ cap })} error={invalid.cap && t.invalid} placeholder={u.optional}/>}
          <Field id="discount-points" label={u.points} unit={t.unit} value={draft.points}
            set={points => update({ points })} error={invalid.points && u.invalid} placeholder="0"/>
        </>}
        <Field id="discount-card" label={u.card} unit={t.unit} value={draft.card}
          set={card => update({ card })} error={invalid.card && u.invalid} placeholder="0"/>
        {draft.percent && !restricted && <p className={styles.help}>{u.capNote}</p>}
      </div>
      <div className={styles.summary}>
        <div role="status" aria-atomic="true" className={styles.stack}>
          {result ? <>
            <span className={styles.caption}>{t.stores[selected]} · {u.net}</span>
            <strong className={styles.total}>{won(result.total)}</strong>
            <div className={styles.differences}>
              {result.applied > 0 && <div><span>{u.coupon}</span><strong>−{won(result.applied)}</strong></div>}
              {result.points > 0 && <div><span>{u.points}</span><strong>−{won(result.points)}</strong></div>}
              {result.card > 0 && <div><span>{u.card}</span><strong>−{won(result.card)}</strong></div>}
              <div><span>{u.saved}</span><strong>{won(result.saved)}</strong></div>
            </div>
          </> : <strong className={bad || over ? styles.error : styles.caption}>
            {bad ? t.error : over ? u.over : u.pending}
          </strong>}
        </div>
        {result && <>
          <button className={styles.action} type="button" id="discount-apply" onClick={() => apply(result.total)}>
            {previous ? u.replace + " · " + previous : u.apply}
          </button>
          <p className={styles.help}>{u.copyNote}</p>
        </>}
      </div>
    </div>
  </>;
}

export function PackFields({ locale, won, packs, change, choices, serum }: Format & {
  serum: boolean;
  packs: Packs; change: (v: Packs) => void; choices: { label: string; amount: number }[];
}) {
  const t = checkoutCopy[locale], u = toolsCopy[locale];
  const { result, invalid } = comparePacks(packs);
  const each = packs.unit === "each";
  const suffix = each ? u.each : packs.unit;
  const quantity = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 2 }) + suffix;
  const label = quantity(each ? 1 : 10);
  const per = locale === "en" || locale === "zh" ? u.per + label : label + u.per;
  const common = result?.common;
  const bottles = serum && packs.unit === "ml" && [packs.a, packs.b].every(p => Number(p.size) === 100)
    && ["1", "2"].includes(packs.a.count) && packs.b.count === "2";
  const totals = bottles && result ? [Number(parseCheckoutAmount(packs.a.price)), Number(parseCheckoutAmount(packs.b.price))] : null;
  const bad = Object.values(invalid).some(group => Object.values(group).some(Boolean));
  return <>
    <p className={styles.hint}>{bottles
      ? "A에는 단품 " + packs.a.count + "병의 결제 총액을, B에는 듀오 한 세트의 결제 총액을 입력하세요."
      : each ? u.noSize : u.packHint}</p>
    <div className={styles.measure}>
      <label htmlFor="pack-unit">{u.measure}</label>
      <select className={styles.select} id="pack-unit" value={packs.unit}
        onChange={e => change({ unit: e.target.value, a: { ...packs.a, size: "" }, b: { ...packs.b, size: "" } })}>
        <option value="ml">ml</option><option value="g">g</option><option value="each">{u.each}</option>
      </select>
    </div>
    <div className={styles.packs}>
      {(["a", "b"] as const).map(key => {
        const pack = packs[key], errors = invalid[key];
        const update = (patch: Partial<typeof pack>) => change({ ...packs, [key]: { ...pack, ...patch } });
        return <fieldset key={key} className={styles.pack}>
          <legend>{u.pack} {key.toUpperCase()}</legend>
          <Field id={"pack-" + key + "-price"} label={u.price} value={pack.price} unit={t.unit}
            set={price => update({ price })} error={errors.price && t.invalid} placeholder={t.placeholder}/>
          {choices.length > 0 && <select className={styles.copy} aria-label={key.toUpperCase() + " " + u.reuse}
            value="" onChange={e => update({ price: choices[Number(e.currentTarget.value)].amount.toLocaleString("ko-KR") })}>
            <option value="" disabled>{u.reuse}</option>
            {choices.map(({label,amount}, i) => <option key={label} value={i}>{label} · {won(amount)}</option>)}
          </select>}
          {!each && <Field id={"pack-" + key + "-size"} label={u.size} value={pack.size} unit={suffix} decimal
            set={size => update({ size })} error={errors.size && u.sizeError}/>}
          <Field id={"pack-" + key + "-count"} label={u.count} value={pack.count} unit={u.each}
            set={count => update({ count })} error={errors.count && u.numberError}/>
        </fieldset>;
      })}
    </div>
    <div className={styles.packSummary} role="status" aria-atomic="true">
      {result ? <>
        <div className={styles.pair}>
          <strong>{result.winner ? u.unitBest + " · " + result.winner : u.same}</strong>
          <span>{per}</span>
        </div>
        {result.rows.map(({amount,unitPrice}, i) => <div key={i} className={styles.pair}>
          <span>{i === 0 ? "A" : "B"} · {quantity(amount)}</span><strong>{won(unitPrice)}</strong>
        </div>)}
        {totals && <div className={styles.pair}>
          <span>100ml 한 병당</span>
          <strong>A {won(totals[0] / Number(packs.a.count))} · B {won(totals[1] / 2)}</strong>
        </div>}
        {result.winner && <div className={styles.pair}><span>{u.difference}</span><strong>{won(result.difference)}</strong></div>}
        {common && result.winner && <div className={styles.equivalent}>
          <span>{u.basis} · {quantity(common.quantity)} ({common.smaller} × {common.copies})</span>
          <strong>{result.winner} · {won(common.difference)} {u.cheaper}</strong>
        </div>}
        {totals && packs.a.count === "1" && <p className={styles.help}>
          {totals[1] === totals[0] ? "듀오와 단품 한 병의 결제 총액이 같습니다."
            : "듀오의 결제 총액은 단품 한 병보다 " + won(Math.abs(totals[1] - totals[0])) + (totals[1] > totals[0] ? " 더 높습니다." : " 더 낮습니다.")}
          {" "}200ml 비교는 같은 할인가로 단품을 두 번 살 수 있다고 가정합니다.
        </p>}
      </> : <strong className={bad ? styles.error : styles.caption}>{bad ? t.error : u.fillPacks}</strong>}
    </div>
  </>;
}
