// A retailer's product code identifies its listing. Ref.NO identifies the manufacturer's variant.
const listings = {
  p1: { code: "110370400011", ref: "1105042" },
  p15: { code: "113340400004", ref: "L5072402" },
  p20: { code: "104050100240", ref: "S0666100" },
  p116: { code: "103988000079", ref: "DOSONP75CV1" },
  p117: { code: "103988000095", ref: "DOSON50V2" },
  p118: { code: "103988000111", ref: "DOSON100V2" },
};

export function shinsegaeDetail(productId) {
  const listing = listings[productId];
  if (listing) return { ...listing, url: productId === "p1" || productId === "p15"
    ? "https://www.ssgdfs.com/kr/goos/initDetailGoos?goos_cd=" + listing.code
    : "https://www.ssgdfs.com/kr/goos/view/0/0/0/" + listing.code };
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

// Keep the established EDT page and its history separate until an EDT 75ml reference is verified.
const doSon75mlRefs = { p9: [], p116: [listings.p116.ref] };
export function isDoSon75ml(productId) {
  return Object.hasOwn(doSon75mlRefs, productId);
}

export function matchesDoSonReference(productId, ref) {
  return !isDoSon75ml(productId) || doSon75mlRefs[productId].includes(ref);
}
