// Convert USD and KRW/USD from up to two decimal places before rounding to won.
function hundredths(value) {
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, decimal = ''] = value.split('.');
  const number = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  return number > 0 ? number : null;
}

/** @param {string} usd @param {string} rate */
export function purchaseExample(usd, rate) {
  const cents = hundredths(usd);
  const fx = hundredths(rate);
  if (!cents || !fx || !Number.isSafeInteger(cents * fx)) return null;
  const krw = Math.round(cents * fx / 10000);
  return krw ? { usd: cents / 100, krw } : null;
}

/**
 * One eligible benefit per order, before any tier has been used.
 * @param {{usd: number, krw: number}} purchase
 * @param {Array<[number, number]>} tiers
 */
export function estimatePayment(purchase, tiers) {
  let credit = 0;
  for (const [minimum, won] of tiers) {
    if (purchase.usd >= minimum) credit = Math.max(credit, won);
  }
  if (credit > purchase.krw) return null;
  return { credit, payment: purchase.krw - credit };
}
