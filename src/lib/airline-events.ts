// Curated from the linked airline notices. Keep the observation date per entry.
// The end of a promotion is independent of the last date eligible for travel.
export const airlines = {
  korean: { name: "대한항공", url: "https://www.koreanair.com/contents/promotion/list" },
  jeju: { name: "제주항공", url: "https://www.jejuair.net/ko/event/event.do" },
  trinity: { name: "트리니티항공", url: "https://www.trinityairways.com/app/promotion/event/list" },
  peach: { name: "피치항공", url: "https://www.flypeach.com/kr" },
} as const;

export type Airline = keyof typeof airlines;
export const airlineIds = Object.keys(airlines) as Airline[];
export const eventTypes = ["항공 운임", "결제 할인", "수하물", "면세 제휴"] as const;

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

export const airlineEvents: AirlineEvent[] = [
  {
    id: "trinity-early-dec26", airline: "trinity", type: "항공 운임",
    title: "얼리버드 코드 DEC26 · 인천발 간사이·나리타 비즈니스 8%",
    target: "인천 출발 일본행 중 두 노선은 비즈니스석 한정",
    period: ["2026-12-10", "2026-12-20"], travel: ["2027-03-01", "2027-10-30"],
    conditions: "홈페이지나 앱에서 할인 코드를 입력하세요. 노선별 탑승일과 할인율이 다르며 유류할증료와 공항시설 사용료는 할인에서 빠집니다.",
    checked: "2026-12-18",
    url: "https://www.trinityairways.com/app/promotion/event/retrieve/lpJCX4P079MqpkYQZ_4Nuw%3D%3D/being/n?langCode=ko-KR&regionCode=KR",
  },
  {
    id: "jeju-bag-dec26", airline: "jeju", type: "수하물",
    title: "연말 감사 세일 · 사전 수하물 5kg 추가 시 20% 할인",
    target: "국제선 중 방콕·다낭·타이베이 등 지정 노선 · 일본 제외",
    period: ["2026-12-16", "2026-12-22"], travel: ["2027-03-01", "2027-03-27"],
    conditions: "국제선 혜택 기준입니다. 사전 수하물 할인 쿠폰을 받고 대상 노선을 확인하세요. 사이판은 5kg 대신 한 개 단위로 적용합니다.",
    checked: "2026-12-18",
    url: "https://www.jejuair.net/ko/event/eventDetail.do?eventNo=0000004492",
  },
  {
    id: "korean-grand-sale-2027", airline: "korean", type: "항공 운임",
    title: "코리아그랜드세일 · 일본 5%, 동남아 10% 운임 할인",
    target: "나리타·간사이·방콕·다낭 등 지정 노선 일반석 세이버·스탠다드",
    period: ["2026-12-01", "2026-12-31"], travel: ["2026-12-17", "2027-03-31"],
    conditions: "2027년 일본 2월 4~7일, 동남아 2월 5~7일은 제외됩니다. 회원 로그인 후 일반 예매 결제 단계에서 쿠폰을 발급·적용하세요. 왕복은 양쪽 좌석 등급이 같아야 합니다. 공동운항·다구간·보너스 항공권과 세금·유류할증료는 제외됩니다.",
    checked: "2026-12-18",
    url: "https://www.koreanair.com/contents/promotion/list/2026/2027kgskorko",
  },
  {
    id: "trinity-dutyfree-dec26", airline: "trinity", type: "면세 제휴",
    title: "국제선 예약 고객 신라·롯데면세점 쿠폰과 등급 혜택",
    target: "트리니티항공 공식 홈페이지·앱에서 국제선을 예약한 고객",
    period: ["2026-09-01", "2026-12-31"], travel: null,
    conditions: "예약 완료 화면, 예약 확인 메일 또는 ‘나의 예약’의 여정 하단 배너에서 받으세요. 구매 후 취소·변경하면 대상에서 제외됩니다. 면세점별 사용 기한과 구매 조건을 확인하세요.",
    checked: "2026-12-18",
    url: "https://www.trinityairways.com/app/promotion/event/retrieve/UVxypUCSti4RZHR1-XUgNg%3D%3D/being/n?langCode=ko-KR&regionCode=KR",
  },
  {
    id: "jeju-kakao-dec26", airline: "jeju", type: "결제 할인",
    title: "카카오페이머니 20만 원 이상 결제 시 3천 원부터 할인",
    target: "한국 출발 전 노선 · 제주항공 회원이 공식 홈페이지·앱에서 원화 결제",
    period: ["2026-12-01", "2026-12-31"], travel: ["2026-12-01", "2027-03-27"],
    conditions: "쿠폰 등을 적용한 최종 결제액 기준입니다. 40만 원 이상이면 6천 원, 60만 원 이상이면 1만 원으로 구간별 금액이 달라집니다. 머니 혜택은 기간 중 1인 1회, 선착순입니다. 결제창에서 할인을 선택해 적용하세요.",
    checked: "2026-12-18",
    url: "https://www.jejuair.net/ko/event/eventDetail.do?eventNo=0000004520",
  },
  {
    id: "trinity-kakao-dec26", airline: "trinity", type: "결제 할인",
    title: "카카오페이 결제용 국제선 8천 원 할인 쿠폰",
    target: "국제선 항공권 15만 원 이상 결제 · 발급 당일 사용",
    period: ["2026-12-12", "2026-12-31"], travel: ["2026-12-12", "2027-10-30"],
    conditions: "다른 쿠폰이나 신분 할인과 함께 쓸 수 없습니다. 공동운항·단체 항공권은 제외되며 예약 취소 시 쿠폰이 복원되지 않습니다. 결제창에서 적용 여부를 확인하세요.",
    checked: "2026-12-18",
    url: "https://www.trinityairways.com/app/promotion/event/retrieve/xviQ8REe6TiP-P844vi3Pg%3D%3D/being/n?langCode=ko-KR&regionCode=KR",
  },
  {
    id: "korean-okayama-dec26", airline: "korean", type: "항공 운임",
    title: "인천 출발 오카야마행 운임 10% 할인 쿠폰",
    target: "편도·왕복 일반석 세이버·스탠다드 · 홈페이지 회원",
    period: ["2026-12-01", "2026-12-31"], travel: ["2026-12-10", "2027-03-20"],
    conditions: "홈페이지나 앱에서 로그인하고 결제 단계의 ‘쿠폰 발급’을 선택하세요. 공동운항, 다구간 여정과 마일리지 항공권은 제외됩니다.",
    checked: "2026-12-18",
    url: "https://www.koreanair.com/contents/promotion/list/2026/okj2026",
  },
  {
    id: "korean-vienna-dec26", airline: "korean", type: "항공 운임",
    title: "인천 출발 비엔나행 운임 7% 할인 쿠폰",
    target: "일반석 스탠다드 · 왕복은 양쪽 모두 해당 등급으로 예약",
    period: ["2026-12-07", "2026-12-31"], travel: ["2026-12-07", "2027-08-31"],
    conditions: "2027년 한국 출발 3월 26일~4월 4일과 4월 30일~5월 2일, 비엔나 귀국편 3월 17~26일은 제외됩니다. 회원 로그인 후 결제 시 쿠폰을 발급하세요. 공동운항·다구간·마일리지 항공권 및 다른 프로모션 쿠폰과의 중복 적용은 제외됩니다.",
    checked: "2026-12-18",
    url: "https://www.koreanair.com/contents/promotion/list/2026/vie2026",
  },
  {
    id: "peach-nagoya-winter", airline: "peach", type: "항공 운임",
    title: "김포 출발 나고야 1박 왕복 특별 운임",
    target: "화·수·목 지정편 MM764·MM767 · 2026년 12월 29~31일 제외",
    period: ["2026-09-29", "2027-01-25"], travel: ["2026-11-04", "2027-01-27"],
    conditions: "출국 다음 날 귀국하는 일정입니다. 두 편 모두 특별 운임 좌석이 남아 있어야 하며 탑승 이틀 전까지 웹에서 예약하세요. 위탁수하물과 좌석 지정은 별도이고 개인 사정으로 변경·환불할 수 없습니다.",
    checked: "2026-12-18",
    url: "https://www.flypeach.com/kr/um/specials/int_shorttrip",
  },
  {
    id: "jeju-transfer-winter", airline: "jeju", type: "결제 할인",
    title: "퀵계좌이체 결제 금액의 0.3% 즉시 할인",
    target: "한국 출발 전 노선 · 원화 1천 원 이상, 할인액 10원 미만 제외",
    period: ["2026-12-07", "2027-03-27"], travel: ["2026-12-07", "2027-03-27"],
    conditions: "공식 홈페이지·앱에서 퀵계좌이체를 선택하세요. 할인액은 10원 단위로 내림 처리합니다. 신용카드와 다른 간편결제, 포인트 항공권은 제외되며 선착순 예산이 소진되면 끝납니다.",
    checked: "2026-12-18",
    url: "https://www.jejuair.net/ko/event/eventDetail.do?eventNo=0000002669",
  },
];

const midnight = (date: string) => Date.parse(date + "T00:00:00+09:00");
const endExclusive = (date: string) => midnight(date) + 86400000;
export const eventBoundaries = airlineEvents.flatMap(({ period, checked }) =>
  [midnight(checked), midnight(period[0]), endExclusive(period[1])]);

export function listedEvents(now: number, items = airlineEvents) {
  return items.filter(({ period, checked }) =>
    midnight(checked) <= now && midnight(period[0]) <= now && now < endExclusive(period[1])
  ).sort((a, b) => a.period[1].localeCompare(b.period[1]));
}

export function periodText([start, end]: Period) {
  const until = start.slice(0, 4) === end.slice(0, 4) ? end.slice(5) : end;
  return (start + " ~ " + until).replaceAll("-", ".");
}
