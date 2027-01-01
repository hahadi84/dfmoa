import { parseCheckoutAmount } from "./checkout-comparison.mjs";

// Parse a single value before touching grouping separators. Decimals are in
// hundredths, so neither fractional percentages nor yen conversion use floats.
/** @param {string} input @param {number} limit */
function hundredths(input, limit) {
  const value = input.normalize("NFKC").trim();
  if (!value) return null;
  const match = /^(0|[1-9]\d{0,4}|[1-9]\d?,\d{3})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return NaN;
  const n = Number(match[1].replace(",", "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return n <= limit * 100 ? n : NaN;
}

/** @param {string} input */
function percentage(input) {
  if (!input.trim()) return 0;
  return hundredths(input.normalize("NFKC").trim().replace(/\s*%$/, ""), 100) ?? NaN;
}

/** @param {string} input */
function optionalWon(input) {
  return /^(?:₩\s*)?0(?:\s*원)?$/.test(input.trim()) ? 0 : parseCheckoutAmount(input) ?? 0;
}

/** @param {{yen: string, rate: string, fee: string}} draft
 * @param {number | null} [bestWon] Cheapest entered KRW total, before adding Japan. */
export function japanTotal({ yen, rate, fee }, bestWon = null) {
  const jpy = yen.normalize("NFKC").trim().replace(/^(?:¥|JPY)\s*/i, "").replace(/\s*(?:円|엔|JPY)$/i, "");
  const price = !yen.trim() ? null : /^(?:[1-9]\d{0,9}|[1-9]\d{0,2}(?:,\d{3}){1,3})$/.test(jpy)
    ? Number(jpy.replaceAll(",", "")) : NaN;
  const fx = hundredths(rate, 99_999);
  const cost = percentage(fee);
  const invalid = { yen: Number.isNaN(price) || Number(price) > 9_999_999_999,
    rate: Number.isNaN(fx) || fx === 0, fee: Number.isNaN(cost) };
  const started = Boolean(yen.trim() || rate.trim() || fee.trim());
  if (!price || !fx || Object.values(invalid).some(Boolean)) return { started, invalid, total: null, range: false };
  // KRW per 100 JPY, including optional fees. Round the final KRW amount only.
  const factor = BigInt(fx) * BigInt(10_000 + cost);
  const numerator = BigInt(price) * factor;
  const total = Number((numerator + 50_000_000n) / 100_000_000n);
  const range = total < 1 || total > 9_999_999_999;
  // A half-won that rounds up to a tie is not a saving. Work backwards from
  // the last numerator below that boundary with the very same fee and rate.
  const limit = bestWon && Number.isSafeInteger(bestWon) && bestWon > 1
    ? Number((BigInt(bestWon) * 100_000_000n - 50_000_001n) / factor) : 0;
  const yenLimit = !range && limit > 0 && limit <= 9_999_999_999 ? limit : null;
  return { started, invalid, total: range ? null : total, range, yenLimit };
}

/** @param {{base:string, percent:boolean, coupon:string, cap:string, points:string, card:string}} draft
 * @param {boolean} [restricted] */
export function discountedTotal(draft, restricted = false) {
  const base = parseCheckoutAmount(draft.base);
  const coupon = restricted ? 0 : draft.percent ? percentage(draft.coupon) : optionalWon(draft.coupon);
  const cap = restricted || !draft.percent ? null : parseCheckoutAmount(draft.cap);
  const points = restricted ? 0 : optionalWon(draft.points);
  const card = optionalWon(draft.card);
  const invalid = { base: Number.isNaN(base), coupon: Number.isNaN(coupon), cap: Number.isNaN(cap),
    points: Number.isNaN(points), card: Number.isNaN(card) };
  if (!base || Object.values(invalid).some(Boolean)) return { invalid, over: false, result: null };
  const applied = draft.percent ? Math.min(Math.floor(base * coupon / 10_000), cap ?? base) : coupon;
  const saved = applied + points + card;
  const total = base - saved;
  return { invalid, over: total <= 0, result: total > 0 ? { total, saved, applied, points, card } : null };
}

/** @param {string} volume */
export function initialPacks(volume) {
  const match = /^(\d+(?:\.\d{1,2})?)\s*(ml|g)$/i.exec(volume.trim());
  const unit = match?.[2].toLowerCase() ?? "each";
  const size = match?.[1] ?? "";
  return { unit, a: { price: "", size, count: "1" }, b: { price: "", size, count: "1" } };
}

/** @param {{price:string,size:string,count:string}} pack @param {boolean} each */
function packValue(pack, each) {
  const price = parseCheckoutAmount(pack.price);
  const size = each ? 100 : hundredths(pack.size, 99_999);
  const count = !pack.count.trim() ? null : /^[1-9]\d{0,2}$/.test(pack.count.trim()) ? Number(pack.count) : NaN;
  const invalid = { price: Number.isNaN(price), size: Number.isNaN(size) || size === 0, count: Number.isNaN(count) };
  return { invalid, value: price && size && count ? { price, quantity: size * count } : null };
}

/** @param {ReturnType<typeof initialPacks>} packs */
export function comparePacks(packs) {
  const each = packs.unit === "each";
  const a = packValue(packs.a, each), b = packValue(packs.b, each);
  const invalid = { a: a.invalid, b: b.invalid };
  if (!a.value || !b.value) return { invalid, result: null };
  const left = a.value, right = b.value;
  // Compare exact ratios before formatting. Quantities are hundredths of a unit.
  const delta = BigInt(left.price) * BigInt(right.quantity) - BigInt(right.price) * BigInt(left.quantity);
  const basis = each ? 1 : 10;
  const bigger = Math.max(left.quantity, right.quantity);
  const smaller = Math.min(left.quantity, right.quantity);
  const multiple = bigger / smaller;
  const common = multiple > 1 && Number.isInteger(multiple) && multiple <= 999
    ? { copies: multiple, smaller: smaller === left.quantity ? "A" : "B", quantity: bigger / 100,
        difference: Number((delta < 0n ? -delta : delta) / BigInt(smaller)) } : null;
  const result = {
    winner: delta === 0n ? null : delta < 0n ? "A" : "B", basis, common,
    rows: [left,right].map(p => ({ amount: p.quantity / 100, unitPrice: p.price * (basis * 100) / p.quantity })),
    difference: Math.abs(Number(delta)) * (basis * 100) / (left.quantity * right.quantity),
  };
  return { invalid, result };
}
