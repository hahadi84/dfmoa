export const FLIGHTS_PATH = "/japan/flight-deals";
export const FLIGHTS_UPDATED = "2026-12-18";

export const peachFares = "https://www.flypeach.com/kr/others/discover_japan";
export const peachBaggage = "https://www.flypeach.com/kr/lm/fares/fees_and_charges";

// Published fare rules, not seat availability. Retire the Tokyo reference when
// the published schedule ends. The Osaka sale closes before the last flight.
export const routes = {
  KIX: {
    city: "오사카", airport: "간사이", carrier: "피치항공", label: "당일 왕복 특가",
    kind: "round", amount: 161500, checked: FLIGHTS_UPDATED,
    until: "2027-01-27T00:00:00+09:00",
    detail: "화·수·목 당일 왕복 전용입니다. 1월 26일 판매 종료.",
    terms: [
      "2027년 1월 26일까지 판매하며 탑승일 이틀 전까지 예약해야 합니다.",
      "탑승은 2027년 1월 28일까지입니다. 2026년 12월 29~31일은 제외됩니다.",
      "인천 07:30 출발(MM712), 간사이 19:50 출발(MM711)입니다. 두 편 모두 특가 좌석이 있어야 하며 변경·환불이 불가합니다.",
    ],
    source: "https://www.flypeach.com/kr/um/specials/int_shorttrip",
    fallback: peachFares,
  },
  NRT: {
    city: "도쿄", airport: "나리타", carrier: "피치항공", label: "편도 시작가",
    kind: "outbound", amount: 90800, checked: FLIGHTS_UPDATED,
    until: "2027-03-28T00:00:00+09:00",
    detail: "인천 출발 편도 기준입니다. 귀국편은 따로 조회하세요.",
    terms: [
      "2027년 3월 27일까지의 Minimum 운임 안내입니다. MM642는 인천 12:40 출발, 나리타 15:15 도착 일정입니다.",
      "한국 출발 발권 수수료와 공항 사용료가 포함됩니다. 날짜별 운임과 운항 여부는 예약할 때 확인하세요.",
    ],
    source: peachFares,
    fallback: "https://flights.zipair.net/en-kr/flights-from-seoul-to-tokyo",
  },
} as const;

export type Destination = keyof typeof routes;
export const destinations = Object.keys(routes) as Destination[];

export function hasPublishedFare(code: Destination, now: number) {
  const route = routes[code];
  return now >= Date.parse(route.checked + "T00:00:00+09:00") && now < Date.parse(route.until);
}

export type Bags = "none" | "return" | "out" | "both";
export type Ticket = {
  mode: "round" | "split";
  round: string;
  out: string;
  back: string;
  outFee: string;
  backFee: string;
};

export function emptyTicket(): Ticket {
  return { mode: "round", round: "", out: "", back: "", outFee: "", backFee: "" };
}

export function applyFare(ticket: Ticket, code: Destination): Ticket {
  const { kind, amount } = routes[code];
  return kind === "round"
    ? { ...ticket, mode: "round", round: amount.toLocaleString("ko-KR") }
    : { ...ticket, mode: "split", out: amount.toLocaleString("ko-KR") };
}

export function parseWon(value: string, allowZero = false) {
  const text = value.normalize("NFKC").trim().replace(/\s*원$/, "");
  if (!/^(?:\d{1,8}|\d{1,3}(?:,\d{3}){1,2})$/.test(text)) return null;
  const amount = Number(text.replaceAll(",", ""));
  if (amount > 99999999 || (!amount && !allowZero)) return null;
  return amount;
}

export function totals(ticket: Ticket, bags: Bags) {
  const out = ticket.mode === "round" ? parseWon(ticket.round) : parseWon(ticket.out);
  const back = ticket.mode === "round" ? 0 : parseWon(ticket.back);
  const outboundFee = bags === "both" || bags === "out" ? parseWon(ticket.outFee, true) : 0;
  const returnFee = bags === "both" || bags === "return" ? parseWon(ticket.backFee, true) : 0;
  const base = out === null || back === null ? null : out + back;
  const extra = outboundFee === null || returnFee === null ? null : outboundFee + returnFee;
  return { base, extra, total: base === null || extra === null ? null : base + extra };
}

export const won = (n: number) => n.toLocaleString("ko-KR") + "원";

export function compareTickets(a: ReturnType<typeof totals>, b: ReturnType<typeof totals>) {
  if (a.total !== null && b.total !== null) {
    const diff = a.total - b.total;
    return diff === 0 ? "두 항공권의 총액이 같습니다."
      : "항공권 " + (diff < 0 ? "A" : "B") + "가 " + won(Math.abs(diff)) + " 더 저렴합니다.";
  }
  if (a.base !== null && b.base !== null && a.base !== b.base) {
    const cheaper = a.base < b.base ? "A" : "B";
    return "항공료는 " + cheaper + "가 " + won(Math.abs(a.base - b.base)) + " 저렴합니다. 수하물 추가 요금을 입력하면 총액을 비교합니다.";
  }
  return a.total !== null || b.total !== null
    ? "다른 항공권도 입력하면 두 총액의 차이를 보여드립니다."
    : "항공료와 선택한 구간의 수하물 요금을 입력하면 총액이 표시됩니다.";
}
