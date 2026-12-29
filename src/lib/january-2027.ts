import type { MonthlyDealReport } from "./content-models";

export const januaryGuide: MonthlyDealReport = {
  slug: "2027-01",
  year: 2027,
  month: 1,
  title: "2027년 1월 면세점 할인 혜택과 결제 예시",
  summary: "신라 아멕스 제휴쿠폰, 신세계 네이버 멤버십, 현대 신한SOL, 롯데 LDF PAY의 사용 조건과 최소 결제액을 비교합니다.",
  benefitRuleIds: [],
  sourceLinks: [],
  publishedAt: "2026-12-29",
  updatedAt: "2026-12-29",
};

// Keep the evidence behind the guide independent of the rolling event feed.
export type JanuaryOffer = {
  id: string;
  store: string;
  name: string;
  startDate: string;
  endDate: string;
  url: string;
  terms: string[];
  example: string;
  estimate?: {
    condition: string;
    tiers: [minimumUsd: number, creditKrw: number][];
  };
};

export const januaryOffers: JanuaryOffer[] = [
  {
    id: "shilla-time",
    store: "신라",
    name: "오전 10시 선착순 쿠폰",
    startDate: "2026-12-15",
    endDate: "2027-01-10",
    url: "https://www.shilladfs.com/estore/kr/ko/event/eventSimplePartView?eventId=E84458",
    estimate: { condition: "온라인 · 선착순 쿠폰 · 1월 10일까지", tiers: [[100, 10000]] },
    terms: [
      "내국인 대상입니다. 오전 10시에 열리는 네 가지 혜택 중 100달러 이상 주문용 1만원 쿠폰은 하루 2,000명까지 받습니다.",
      "PC와 모바일을 합쳐 하루 한 가지만 선택할 수 있습니다. 발급일 23시 59분까지 사용해야 하며 일부 브랜드는 제외됩니다.",
    ],
    example: "1월 9일에 받은 쿠폰으로 10일에 결제할 수 없습니다. 주문할 날에 쿠폰을 받으세요.",
  },
  {
    id: "shinsegae",
    store: "신세계",
    name: "네이버 멤버십 면세포인트와 쇼핑지원금",
    startDate: "2026-05-01",
    endDate: "2027-04-30",
    url: "https://www.ssgdfs.com/kr/event/initEventDetail?event_no=E250258715",
    estimate: { condition: "오프라인 · 네이버 쇼핑지원금", tiers: [[50, 6000], [150, 18000], [300, 38000], [600, 75000], [800, 100000]] },
    terms: [
      "한국 여권을 등록한 신세계면세점 회원이 네이버 멤버십도 이용 중이라면 매장 안내데스크에서 본인 여권과 멤버십패스 QR을 제시하세요. 월 1회 발급하며 그달 말까지 씁니다.",
      "면세포인트 5,000원은 온·오프라인에서 쓸 수 있습니다. 쇼핑지원금은 명동점과 인천공항 T1·T2에서만 씁니다. 두 혜택을 함께 쓸 수 있지만 계산에는 지원금만 넣었습니다.",
      "BLACK 등급 할인 후 금액으로 구간을 정합니다. 영수증 한 장에는 남은 지원금 중 조건에 맞는 가장 큰 금액 한 건만 적용됩니다. 다른 행사의 지원금과 합칠 수 없습니다.",
    ],
    example: "정가 350달러에서 20%를 할인받으면 280달러입니다. 달러당 1,400원으로 계산하면 392,000원입니다. 첫 주문에 150달러 구간 지원금 18,000원을 쓰면 374,000원, 면세포인트 5,000원까지 쓸 수 있다면 369,000원을 냅니다.",
  },
  {
    id: "hyundai",
    store: "현대",
    name: "신한SOL뱅크 회원 H.oney",
    startDate: "2026-01-01",
    endDate: "2027-01-31",
    url: "https://www.hddfs.com/event/op/evnt/evntDetail.do?evntId=0007041",
    estimate: { condition: "온라인·무역센터점 · H.oney 발급", tiers: [[100, 11000], [300, 33000], [500, 55000]] },
    terms: [
      "신한SOL뱅크 제휴 대상인 내국인 본인이 행사 페이지에서 혜택 코드를 등록합니다. ID당 매월 한 번 참여하며 발급한 선불카드는 30일간 유효합니다.",
      "주문당 한 장만 쓸 수 있고 다른 선불카드와 함께 쓸 수 없습니다. 개별 할인율 합계가 30% 이상인 상품과 판매가 대비 30% 이상 할인된 영수증은 제외됩니다.",
    ],
    example: "결제 기준액이 299달러면 11,000원, 300달러면 33,000원입니다. 추가할 상품의 실제 가격과 두 구간의 차액 22,000원을 비교하세요.",
  },
  {
    id: "shilla-amex",
    store: "신라",
    name: "아멕스 플래티늄 이상 제휴쿠폰",
    startDate: "2026-05-13",
    endDate: "2027-05-12",
    url: "https://www.shilladfs.com/estore/kr/ko/event/eventView?eventId=E82728",
    terms: [
      "한국 여권을 가진 내국인 중 국내에서 발급한 본인 명의 아멕스 플래티늄 이상 제휴카드 소지자가 대상입니다. 카드 등급을 확인한 뒤 아멕스에서 받은 쿠폰번호를 행사 종료 전까지 신라에 등록하세요.",
      "멤버십 할인 후 50달러 이상이면 결제 화면에 제휴쿠폰이 표시됩니다. 지급일부터 60일간 사용하며 브랜드에 따라 제한이 있습니다.",
    ],
    example: "55달러 상품에 멤버십 할인 10%를 받으면 49.50달러가 되어 표시 기준에 미달합니다. 최대 5만원 중 실제로 쓸 수 있는 금액은 결제 화면에서 확인하세요.",
  },
  {
    id: "lotte",
    store: "롯데",
    name: "명동본점 붉은 양 사진 이벤트",
    startDate: "2026-12-12",
    endDate: "2027-01-11",
    url: "https://kor.lottedfs.com/kr/event/eventDetail?evtDispNo=1057126",
    terms: [
      "1월 11일은 전체 기획전 종료일입니다. 명동본점 LDF PAY 1만원은 선착순 2,027명으로 예산 소진 시 끝납니다. 방문 전 잔여 수량을 확인하세요.",
      "구매 전 오프라인 회원으로 가입한 개별 여행객이 대상입니다. 롯데타운 라이트 광고 속 붉은 양을 직접 촬영해 본인 실물 여권과 함께 서비스데스크에 제시하세요. 화면 캡처는 인정되지 않습니다.",
      "행사 중 한 번만 받으며 명동본점에서 받은 날 영업 종료 전까지 씁니다. 일부 명품과 담배, 주류 등은 사용이 제한될 수 있습니다.",
    ],
    example: "같은 기획전의 인천공항점 LDF PAY 사용 기한은 2026년 12월 31일입니다. 1월 출국 때는 이 혜택을 사용할 수 없습니다.",
  },
];
