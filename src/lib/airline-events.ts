import initial from "../../data/content/airline-events.json";
import { validateFeed, lastVisibleTime, types } from "./airline-event-feed.mjs";

export const airlines = {
  korean: { name: "대한항공", url: "https://www.koreanair.com/contents/promotion/list" },
  jeju: { name: "제주항공", url: "https://www.jejuair.net/ko/event/event.do" },
  trinity: { name: "트리니티항공", url: "https://www.trinityairways.com/app/promotion/event/list" },
  peach: { name: "피치항공", url: "https://www.flypeach.com/kr" },
} as const;

export type Airline = keyof typeof airlines;
export const airlineIds = Object.keys(airlines) as Airline[];
export const eventTypes = types;

type Period = [from: string, through: string];
export type AirlineEvent = {
  id: string;
  airline: Airline;
  type: typeof eventTypes[number];
  title: string;
  target: string;
  period: Period;
  travel: Period | null;
  conditions: string;
  checked: string;
  url: string;
};

export type AirlineFeed = { updatedAt: string; events: AirlineEvent[] };
export const initialFeed = validateFeed(initial, Date.parse(initial.updatedAt)) as AirlineFeed;
export const airlineEvents = initialFeed.events;

export function newerFeed(current: AirlineFeed, incoming: unknown): AirlineFeed {
  try {
    const next = validateFeed(incoming) as AirlineFeed;
    return next.updatedAt > current.updatedAt ? next : current;
  } catch {
    return current;
  }
}

const midnight = (date: string) => Date.parse(date + "T00:00:00+09:00");
export function boundaries(items: AirlineEvent[]) {
  return items.flatMap(item => [midnight(item.checked), midnight(item.period[0]), lastVisibleTime(item)]);
}

export function listedEvents(now: number, items = airlineEvents) {
  return items.filter(item =>
    midnight(item.checked) <= now && midnight(item.period[0]) <= now && now < lastVisibleTime(item)
  ).sort((a, b) => a.period[1].localeCompare(b.period[1]));
}

export function periodText([start, end]: Period) {
  const until = start.slice(0, 4) === end.slice(0, 4) ? end.slice(5) : end;
  return (start + " ~ " + until).replaceAll("-", ".");
}
