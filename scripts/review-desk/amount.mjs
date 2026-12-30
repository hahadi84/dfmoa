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

// Only the visible text of one signed-out product, pasted by the operator.
// Never save the clipboard, infer a currency, or derive stock from the price.
export function parseShinsegaeSelection(value, identity) {
  if (identity?.store !== "shinsegae" || !identity.manufacturerRef || value.length > 12000) return;
  const text = value.normalize("NFKC").replace(/\r\n?/g, "\n").replace(/\t/g, "\n").trim();
  if (/[<>]|품\s*절|재\s*입\s*고|(?:판매|구매|주문)\s*(?:중지|중단|불가|종료|제한)|sold\s*out|out of stock/i.test(text)) return;
  const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
  const key = line => line.replace(/\s/g, "").toLowerCase();
  const title = lines.findIndex(line => key(line) === key(identity.title));
  if (title < 1 || !lines.slice(0, title).some(line =>
    key(line) === key(identity.brand) || line.startsWith(identity.brand + " ") &&
      /^[A-Za-z .'\x60’-]+$/.test(line.slice(identity.brand.length)))) return;
  if (lines.filter(line => key(line) === "바로구매").length !== 1) return;
  const codes = [...text.matchAll(/(?:^|\s)(Ref\.\s*NO|상품\s*코드)\s*[:：]?\s*(\S+)/gi)];
  if (codes.length !== 2 || !codes.some(([, label, ref]) => /^ref/i.test(label) && ref === identity.manufacturerRef) ||
      !codes.some(([, label, code]) => label.startsWith("상품") && "shinsegae-" + code === identity.id)) return;
  // Reject multiple prices, including a member amount on another line.
  if (text.match(/판매가/g)?.length !== 1 || text.match(/\$|\bUSD\b/gi)?.length !== 1 ||
      text.match(/\d\s*원/g)?.length !== 1) return;
  const label = lines.findIndex(line => /^판매가(?:\s|$)/.test(line));
  if (label <= title || /회원|쿠폰|할인|적립|로그인|특가|카드/.test(lines.slice(title + 1, label).join(" "))) return;
  for (let end = label + 1; end <= Math.min(label + 4, lines.length); end++) {
    const price = parsePriceLine(lines.slice(label, end).join(" "));
    if (price && !/^(?:회원\s*(?:가|전용)|쿠폰\s*적용|카드\s*전용)/.test(lines[end] ?? "")) return price;
  }
}
