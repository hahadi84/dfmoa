import { shillaCollectionDetail, shinsegaeDetail, SHINSEGAE_REVIEW_ANR, SHINSEGAE_REVIEW_LIQUOR } from "./shinsegae-product-details.mjs";
import { pilotBottle } from "./whisky-pilot.mjs";
import { observationState } from "./observation-policy.mjs";
import { isVerifiedProductOffer } from "./product-offer-validation.mjs";

// Review targets only. Never make automated requests to these search pages.
const bottleSearches = {
  p25: { lotte: "발렌타인 21년 700ml", shinsegae: "발렌타인 21년" },
  p26: { lotte: "조니워커 블루 라벨 750ml", shinsegae: "조니워커 블루라벨" },
  p29: { lotte: "로얄살루트 21년 더 시그니처 블렌드 700ml", shinsegae: "로얄살루트 21년" },
};

const lotteListings = {
  p1: { code: "20000521463", ref: "1105042" },
  p12: { code: "10002012173", ref: "107360" },
  p17: { code: "20000729161", ref: "PG5401" },
};

// Public guest listings for manual checks only. Keep the scheduled sources unchanged.
const shillaReviews = {
  p12: { code: "370545", sku: "036913000101", ref: "107360", title: "블루 드 샤넬 오 드 빠르펭 스프레이 100ml" },
  p17: { code: "4721722", sku: "001810000515", ref: "PG5401", title: "Advanced Night Repair 어드밴스드 나이트 리페어 싱크로나이즈드 멀티-리커버리 콤플렉스 100ml" },
  p116: { code: "5031434", sku: "064113000627", ref: "DOSONP75CV1" },
};

export function reviewTarget(product, store, observedUrl = "") {
  if (store === "shilla") {
    const bottle = pilotBottle(product.id);
    if (bottle) return { code: bottle.shillaCode, sku: bottle.shillaSku, title: bottle.shillaTitle,
      ref: bottle.shillaRef, url: bottle.shillaUrl };
    const listing = shillaReviews[product.id];
    if (listing) return { ...listing, url: "https://www.shilladfs.com/estore/kr/ko/p/" + listing.code };
    return shillaCollectionDetail(product.id);
  }
  if (!["lotte", "shinsegae"].includes(store)) return;
  const lotte = store === "lotte";
  if (!lotte && product.id === "p17" && observedUrl === SHINSEGAE_REVIEW_ANR) {
    return { ...shinsegaeDetail(product.id), url: observedUrl };
  }
  if (!lotte && pilotBottle(product.id) && observedUrl === SHINSEGAE_REVIEW_LIQUOR) {
    return { id: "review-" + product.id + "-shinsegae", title: pilotBottle(product.id).title, url: observedUrl };
  }
  const bottle = bottleSearches[product.id];
  if (bottle) {
    const url = lotte ? "https://kor.lottedfs.com/kr/search?comSearchWord=" + encodeURIComponent(product.query)
      : "https://www.ssgdfs.com/kr/search/total?query=" + encodeURIComponent(bottle.shinsegae);
    return { url, id: "review-" + product.id + "-" + store, title: lotte ? bottle.lotte : product.query };
  }
  if (lotte && Object.hasOwn(lotteListings, product.id)) {
    const listing = lotteListings[product.id];
    return { ...listing, url: "https://kor.lottedfs.com/kr/product/productDetail?prdNo=" + listing.code };
  }
  if (store === "shinsegae") return shinsegaeDetail(product.id);
}

// Preflight only. No collection, file writes, automatic approvals or history updates.
export function validateReview(row, product, now = Date.now()) {
  const detail = product && reviewTarget(product, row.store, row.url);
  if (!detail || row.productId !== product.id || row.url !== detail.url ||
      row.id !== (detail.id ?? row.store + "-" + (detail.sku ?? detail.code)) || row.manufacturerRef !== detail.ref ||
      (detail.title && row.title !== detail.title) ||
      !isVerifiedProductOffer(product, row)) throw new Error("등록된 공식 상품과 일치하지 않습니다.");
  if (!/(?:Z|[+-]\d\d:\d\d)$/.test(row.checkedAt) || Date.parse(row.checkedAt) > now ||
      observationState(row.checkedAt, now) !== "recent") throw new Error("실제 확인 시각과 시간대를 확인하세요.");
  if (row.soldOut === true) {
    if (row.priceKrw != null || row.priceUsd != null) throw new Error("품절에는 가격을 기록할 수 없습니다.");
  } else if (row.soldOut !== false || row.priceBasis !== "guest" ||
      !Number.isSafeInteger(row.priceKrw) || row.priceKrw <= 0 || !Number.isFinite(row.priceUsd) || row.priceUsd <= 0) {
    throw new Error("재고와 로그인 전 원화·달러 가격을 확인하세요.");
  }
}

// Approval happens in the local review tool. A remote file may only append to
// the published history. Never accept a partial update or replace an old row.
export function checkedLedger(candidate, previous, products, now = Date.now()) {
  if (!Array.isArray(candidate) || candidate.length < previous.length) throw new Error("이전 확인 기록이 누락됐습니다.");
  const latest = new Map();
  for (const [i, row] of candidate.entries()) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("확인 기록 형식 오류");
    const key = row.productId + "/" + row.store;
    const stamp = Date.parse(row.checkedAt);
    if (i < previous.length) {
      const old = previous[i];
      if (Object.keys(row).length !== Object.keys(old).length ||
          Object.keys(old).some(field => old[field] !== row[field])) throw new Error("이전 확인 기록이 변경됐습니다.");
    } else {
      const permitted = ["productId", "store", "id", "brand", "title", "manufacturerRef", "url", "checkedAt", "soldOut",
        ...(row.soldOut ? [] : ["priceBasis", "priceKrw", "priceUsd"])];
      if (Object.keys(row).some(field => !permitted.includes(field)) ||
          !["shilla", "shinsegae", "lotte"].includes(row.store) ||
          typeof row.brand !== "string" || !row.brand.trim() || typeof row.title !== "string" || !row.title.trim() ||
          (!row.soldOut && !/^\d+(?:\.\d{1,2})?$/.test(String(row.priceUsd)))) throw new Error("가격 또는 품절 기록 형식 오류");
      if (typeof row.checkedAt !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(row.checkedAt) ||
          !Number.isFinite(stamp) || stamp > now || stamp <= (latest.get(key) ?? 0) ||
          new Date(row.checkedAt.slice(0, 19) + "Z").toISOString().slice(0, 19) !== row.checkedAt.slice(0, 19))
        throw new Error("미래·중복·역순 또는 잘못된 확인 시각입니다.");
      // Old entries are allowed in the archive. Eligibility is always recalculated
      // at read time. A newer stock notice still supersedes an expired price.
      validateReview(row, products.find(p => p.id === row.productId), stamp);
    }
    latest.set(key, Math.max(stamp, latest.get(key) ?? 0));
  }
  return candidate;
}
