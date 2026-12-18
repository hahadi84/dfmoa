// Shared by the daily importer, static build, function and browser.
const notices = {
  korean: /^https:\/\/www\.koreanair\.com\/contents\/promotion\/list\/20\d\d\/[A-Za-z0-9_-]+$/,
  jeju: /^https:\/\/www\.jejuair\.net\/ko\/event\/eventDetail\.do\?eventNo=\d{10}$/,
  trinity: /^https:\/\/www\.trinityairways\.com\/app\/promotion\/event\/retrieve\/[A-Za-z0-9_-]+(?:%3D){0,2}\/being\/n\?langCode=ko-KR&regionCode=KR$/,
  peach: /^https:\/\/www\.flypeach\.com\/kr\/(?:um\/specials|others|campaign)\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/,
};
export const carriers = Object.keys(notices);
export function isNotice(airline, url) {
  return carriers.includes(airline) && typeof url === "string" && notices[airline].test(url);
}
export const types = /** @type {const} */ (["항공 운임", "결제 할인", "수하물", "면세 제휴"]);
const dayMs = 86400000;
export const koreanDay = ms => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
const midnight = day => Date.parse(day + "T00:00:00+09:00");
export function lastVisibleTime(item) {
  // Exclusive cutoff. A failed collector must not keep offers alive indefinitely.
  return Math.min(midnight(item.period[1]) + dayMs, midnight(item.checked) + 7 * dayMs);
}

function validDay(value) {
  return typeof value === "string" && /^20\d\d-\d\d-\d\d$/.test(value)
    && Number.isFinite(midnight(value)) && koreanDay(midnight(value)) === value;
}

function period(value) {
  return Array.isArray(value) && value.length === 2 && value.every(validDay) && value[0] <= value[1];
}

const fields = ["id", "airline", "type", "title", "target", "period", "travel", "conditions", "checked", "url"];
function plain(text, limit) {
  return typeof text === "string" && text.length > 0 && text.length <= limit
    && text.trim() === text && !/[<>\r\n]|https?:\/\//i.test(text);
}

export function validateFeed(feed, now = Date.now()) {
  const stamp = Date.parse(feed?.updatedAt);
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString() !== feed.updatedAt || stamp > now + 300000
      || !Array.isArray(feed.events) || feed.events.length > 200 || Object.keys(feed).length !== 2) {
    throw Error("Invalid airline feed");
  }
  const ids = new Set(), urls = new Set();
  for (const item of feed.events) {
    if (!item || Object.keys(item).length !== fields.length || !fields.every(k => Object.hasOwn(item, k))
        || typeof item.id !== "string" || !/^[a-z0-9-]{3,80}$/.test(item.id) || ids.has(item.id)
        || !carriers.includes(item.airline) || !types.includes(item.type)
        || !isNotice(item.airline, item.url) || urls.has(item.url)
        || !plain(item.title, 100) || !plain(item.target, 180) || !plain(item.conditions, 500)
        || !validDay(item.checked) || item.checked > koreanDay(stamp)
        || !period(item.period) || item.period[1] < item.checked
        || (item.travel !== null && (!period(item.travel) || item.travel[1] < item.period[0]))) {
      throw Error("Invalid or duplicate airline notice " + item?.id);
    }
    ids.add(item.id);
    urls.add(item.url);
  }
  return feed;
}
