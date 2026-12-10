import type { Store, StoreId } from "./site-data";

type BottleStore = {
  offerId: string;
  productUrl?: string;
  purchaseNote?: string;
};

export type BottleComparison = {
  headingId: string;
  specification: string;
  conditionsHeading: string;
  storeOrder: readonly ("lotte" | "shilla" | "shinsegae")[];
  stores: Partial<Record<StoreId, BottleStore>>;
};

const creedShillaId = "shilla-162513000012";

export const singleBottleProducts: Partial<Record<string, BottleComparison>> = {
  "estee-lauder-anr-100ml": {
    headingId: "estee-prices-heading",
    specification: "어드밴스드 나이트 리페어 100ml 한 병 · PG5401",
    conditionsHeading: "혜택 조건",
    storeOrder: ["lotte", "shilla", "shinsegae"],
    stores: { shilla: { offerId: "shilla-001810000515" } },
  },
  "creed-aventus-50ml": {
    headingId: "creed-prices-heading",
    specification: "어벤투스 오 드 퍼퓸 오리지널 50ml 한 병 · 품번 1105042",
    conditionsHeading: "구매·혜택 조건",
    storeOrder: ["shilla", "lotte", "shinsegae"],
    stores: {
      lotte: {
        offerId: "lotte-20000521463",
        productUrl: "https://kor.lottedfs.com/kr/product/productDetail?prdNo=20000521463",
        purchaseNote: "출국일 재고와 회원가 확인",
      },
      shilla: {
        offerId: creedShillaId,
        productUrl: "https://www.shilladfs.com/estore/kr/ko/p/3390888",
        purchaseNote: "제주공항 출국 시 구매 불가",
      },
      shinsegae: {
        offerId: "shinsegae-110370400011",
        productUrl: "https://www.ssgdfs.com/kr/goos/initDetailGoos?goos_cd=110370400011",
        purchaseNote: "로그인 후 회원가와 출국일 재고 확인",
      },
    },
  },
};

export function offerPickupAirports(store: Store | undefined, offerId?: string) {
  const airports = store?.pickupAirports ?? [];
  return offerId === creedShillaId ? airports.filter(airport => airport !== "CJU") : airports;
}
