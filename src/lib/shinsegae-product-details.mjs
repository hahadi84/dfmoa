// A retailer's product code identifies its listing. Ref.NO identifies the manufacturer's variant.
const listings = {
  p1: { code: "110370400011", ref: "1105042" },
  p15: { code: "113340400004", ref: "L5072402" },
  p17: { code: "101030100636", ref: "PG5401" },
  p20: { code: "104050100240", ref: "S0666100" },
  p116: { code: "103988000079", ref: "DOSONP75CV1" },
  p117: { code: "103988000095", ref: "DOSON50V2" },
  p118: { code: "103988000111", ref: "DOSON100V2" },
};

export function shinsegaeDetail(productId) {
  const listing = listings[productId];
  if (listing) return { ...listing, url: ["p1", "p15", "p17"].includes(productId)
    ? "https://www.ssgdfs.com/kr/goos/initDetailGoos?goos_cd=" + listing.code
    : "https://www.ssgdfs.com/kr/goos/view/0/0/0/" + listing.code };
}

export const SHINSEGAE_BEAUTY = "https://www.ssgdfs.com/kr/dispctg/ctg/beauty";
export const SHINSEGAE_LIQUOR = "https://www.ssgdfs.com/kr/shop/liquor_home";

// Browsed manually. These are not extra collection routes.
export const SHINSEGAE_REVIEW_LIQUOR = "https://wkr.ssgdfs.com/kr/dispctg/ctg/liquor";
export const SHINSEGAE_REVIEW_ANR = "https://wkr.ssgdfs.com/kr/goos/view/esteelauder/skincare/0/" + listings.p17.code;

// A featured card must independently expose the exact product and variant.
export function featuredShinsegaeDetail(code) {
  const id = Object.keys(listings).find(key => listings[key].code === code);
  return id && shinsegaeDetail(id);
}

// Codes and manufacturer references are verified per retailer, including two distinct Kiehl's references.
const shillaListings = {
  p20: { code: "4141165", sku: "053810000378", ref: "S0666105" },
  p117: { code: "5058179", sku: "064113000598", ref: "DOSON50V2" },
  p118: { code: "5094207", sku: "064113000599", ref: "DOSON100V2" },
};

export function shillaDetail(productId) {
  const listing = shillaListings[productId];
  if (listing) return { ...listing, url: "https://www.shilladfs.com/estore/kr/ko/p/" + listing.code };
}

// These products also have valid older search observations and images. Only
// require detail evidence for offers collected from the new product pages.
const shillaSearchUpgrades = {
  p1: { code: "3390888", sku: "162513000012", ref: "1105042" },
  p3: { code: "5899365", sku: "670610001167", ref: "111175065" },
  p10: { code: "5495371", sku: "163113000265", ref: "65204847" },
  p15: { code: "4428115", sku: "209313000004", ref: "L5072402" },
  p102: { code: "5521557", sku: "284429000023", ref: "92485311" },
};

export function shillaCollectionDetail(productId) {
  const listing = shillaSearchUpgrades[productId];
  if (!listing) return shillaDetail(productId);
  return { ...listing, url: "https://www.shilladfs.com/estore/kr/ko/p/" + listing.code };
}

// Keep the established EDT page and its history separate until an EDT 75ml reference is verified.
const doSon75mlRefs = { p9: [], p116: [listings.p116.ref] };
export function isDoSon75ml(productId) {
  return Object.hasOwn(doSon75mlRefs, productId);
}

export function matchesDoSonReference(productId, ref) {
  return !isDoSon75ml(productId) || doSon75mlRefs[productId].includes(ref);
}
