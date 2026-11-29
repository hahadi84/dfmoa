import latest from "../../data/content/benefit-latest.json";
import type { Product } from "./site-data";

export type CalculatorEvent = Pick<(typeof latest.benefits)[number], "id" | "storeId" | "title" | "description" | "endDate" | "startDate" | "url" | "checkedAt">;

export function calculatorEvents(product: Product): CalculatorEvent[] {
  const terms = [product.query, product.brand, product.displayName].map(s => s.toLowerCase()).filter(s => s.length >= 2);
  return latest.benefits.map(event => {
    const text = (event.title + " " + event.description).toLowerCase();
    const score = terms.some(term => text.includes(term)) ? 2 :
      /출국예정일|출국일자|출석체크|신규가입|신규 가입/.test(event.title) ? 1 : 0;
    return { event, score };
  }).filter(x => x.score > 0).sort((a,b) => b.score - a.score).map(x => x.event);
}
