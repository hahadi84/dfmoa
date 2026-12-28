// Accept a single copied guest price line, never a page, a conversion or a promotional price.
export function parsePriceLine(value) {
  const line = value.normalize("NFKC").trim().replace(/\s+/g, " ");
  const pair = /^(?:판매가\s*)?(?:US\$|\$|USD)\s*(\d+(?:\.\d{1,2})?)(?=[\s/·|(₩])\s*(?:\/|·|\|)?\s*(\()?\s*(?:₩\s*)?(\d{1,3}(?:,\d{3})+|\d+)\s*(원)?\s*(\))?$/i.exec(line);
  if (!pair || Boolean(pair[2]) !== Boolean(pair[5]) || (!pair[4] && !line.includes("₩"))) return;
  const priceUsd = Number(pair[1]);
  const priceKrw = Number(pair[3].replaceAll(",", ""));
  if (priceUsd > 0 && priceUsd <= Number.MAX_SAFE_INTEGER / 100 && Number.isSafeInteger(priceKrw) && priceKrw > 0) {
    return { priceBasis: "guest", priceUsd, priceKrw };
  }
}
