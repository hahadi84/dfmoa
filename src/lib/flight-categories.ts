import { destinations, FLIGHTS_PATH, hasPublishedFare, routes } from "./japan-flights";

// Each group owns its guide and calculator. Add future markets here without
// changing the main navigation or coupling the index to country-specific rules.
export const flightCategories = [
  {
    country: "일본",
    origin: "인천",
    path: FLIGHTS_PATH,
    routes: destinations.map(code => ({
      code, ...routes[code], isPublished: (now: number) => hasPublishedFare(code, now),
    })),
  },
];

const origins = new Set(flightCategories.map(group => group.origin));
const cities = [...new Set(flightCategories.flatMap(group => group.routes.map(route => route.city)))];
export const flightSummary = (origins.size === 1 ? `${flightCategories[0].origin}발 ` : "") +
  cities.slice(0, 2).join("·") + (cities.length > 2 ? ` 외 ${cities.length - 2}곳` : "");
