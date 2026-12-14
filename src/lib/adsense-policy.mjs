export const ADSENSE_PUBLISHER = "ca-pub-2271072565444318";
export const ADSENSE_SLOTS = { top: "9746388185", results: "2607098911" };
// Each eligible home document uses one channel for both its manual units and Auto ads.
/** @param {string} pathname @param {string} [homeAdHeight] */
export function adChannelForPath(pathname, homeAdHeight) {
 if (pathname !== "/") return undefined;
 if (homeAdHeight === "90") return "6493853511";
 if (homeAdHeight === "250") return "5180771847";
 return "6494919170";
}
export function isAdSenseHost(hostname) { return hostname === "dfmoa.com" || hostname === "www.dfmoa.com"; }
export function isAdContentPath(pathname) {
 const path = pathname.replace(/^\/(en|ja|zh)(?=\/|$)/, "").replace(/\/+$/, "") || "/";
 return path === "/" || /^\/(product|category|brand|guide|airport|benefit-reports|deals)(\/|$)/.test(path) || ["/benefits","/search","/price-compare","/compare","/japan","/travelers","/best-seller-examples"].includes(path);
}
// Benefits owns its single banner after the introduction, not above its title.
export function hasInlineTopAd(pathname) { return pathname.replace(/\/$/, "") === "/benefits"; }
const requested = new WeakSet();
// A streamed result can disappear and return as the shopper changes queries.
// Only one paid request per search slot is allowed in this mounted search view.
export function isRequested(scope) { return Boolean(scope && requested.has(scope)); }
export function hasSearchAdContent({ resolved, hasRecentPrice, hasError, hasChoices }) {
 return Boolean(resolved && hasRecentPrice && !hasError && !hasChoices);
}
export function canRequestAd(hostname, element) {
 return isAdSenseHost(hostname) && Boolean(element) && !requested.has(element) && !element.getAttribute("data-adsbygoogle-status") && !element.getAttribute("data-ad-status") && element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0;
}
export function markAdRequested(element) { requested.add(element); }
