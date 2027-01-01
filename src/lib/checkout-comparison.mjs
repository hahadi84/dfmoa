// Amounts are final KRW totals, unrelated to store offers or estimated discounts.
/** @param {string} input */
export function parseCheckoutAmount(input) {
  const text = input.trim();
  if (!text) return null;
  const match = /^(?:₩\s*)?([1-9]\d{0,9}|[1-9]\d{0,2}(?:,\d{3}){1,3})(?:\s*원)?$/.exec(text);
  if (!match) return NaN;
  const amount = Number(match[1].replaceAll(",", ""));
  return amount <= 9_999_999_999 ? amount : NaN;
}

/** @param {string[]} inputs */
export function compareCheckoutAmounts(inputs) {
  const values = inputs.map(parseCheckoutAmount);
  const invalid = values.map(value => Number.isNaN(value));
  const entries = values.flatMap((amount, index) =>
    amount === null || Number.isNaN(amount) ? [] : [{ index, amount }]
  );
  // Never show a partial winner if a pasted or edited amount is still invalid.
  if (invalid.includes(true) || entries.length < 2) {
    return { invalid, count: entries.length, result: null };
  }
  entries.sort((a, b) => a.amount - b.amount);
  const lowest = entries[0].amount;
  const winners = entries.filter(entry => entry.amount === lowest).map(entry => entry.index);
  const gaps = entries.slice(winners.length).map(({ index, amount }) => ({ index, gap: amount - lowest }));
  return { invalid, count: entries.length, result: { lowest, winners, gaps } };
}
