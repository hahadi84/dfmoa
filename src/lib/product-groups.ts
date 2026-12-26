import type { Product } from "./site-data";

const groups = [
  { ids: ["p17", "p3", "p18", "p4", "p22", "p23"], reason: "세럼·에센스 비교" },
  { ids: ["p20", "p21"], reason: "보습 크림 비교" },
  { ids: ["p25", "p29"], reason: "21년산 700ml · 온라인과 기내" },
  { ids: ["p25", "p26", "p29"], reason: "위스키 면세점별 가격" },
  { ids: ["p5", "p6", "p25", "p26", "p27", "p28", "p29", "p30"], reason: "다른 위스키의 규격과 판매처" },
  { ids: ["p51", "p52", "p53"], reason: "기계식 시계 모델 비교" },
  { ids: ["p91", "p92", "p93", "p100", "p101", "p102"], reason: "이어폰·헤드폰 비교" },
];

export function sharedProductGroup(source: Product, other: Product) {
  return groups.find(g => g.ids.includes(source.id) && g.ids.includes(other.id));
}
