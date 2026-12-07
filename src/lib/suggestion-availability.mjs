import { COMPARISON_WINDOW_MS, observationState } from "./observation-policy.mjs";

const storeNames = { shilla: "신라", shinsegae: "신세계", lotte: "롯데", hyundai: "현대" };
const koreanDate = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });

export function suggestionAvailability(offers, now = Date.now()) {
  const latest = new Map();
  for (const offer of offers) {
    if (!Object.hasOwn(storeNames, offer.storeId) || !(Number.isFinite(offer.krwPrice) && offer.krwPrice > 0) ||
        observationState(offer.observedAt, now) !== "recent") continue;
    const time = Date.parse(offer.observedAt);
    latest.set(offer.storeId, Math.max(time, latest.get(offer.storeId) ?? 0));
  }
  if (!latest.size) return "최근 확인가 없음";
  const newest = Math.max(...latest.values());
  const stores = [...latest].filter(([, time]) => newest - time <= COMPARISON_WINDOW_MS);
  const coverage = stores.length === 1 ? storeNames[stores[0][0]] + " 1곳" : stores.length + "곳 가격 비교 가능";
  return coverage + " · " + koreanDate.format(newest) + " 확인";
}
