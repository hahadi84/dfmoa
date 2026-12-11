// A retailer's product code identifies its listing. Ref.NO identifies the manufacturer's variant.
const listings = {
  p20: { code: "104050100240", ref: "S0666100" },
  p116: { code: "103988000079", ref: "DOSONP75CV1" },
};

export function shinsegaeDetail(productId) {
  const listing = listings[productId];
  if (listing) return { ...listing, url: "https://www.ssgdfs.com/kr/goos/view/0/0/0/" + listing.code };
}

// Keep the established EDT page and its history separate until an EDT 75ml reference is verified.
const doSon75mlRefs = { p9: [], p116: [listings.p116.ref] };
export function isDoSon75ml(productId) {
  return Object.hasOwn(doSon75mlRefs, productId);
}

export function matchesDoSonReference(productId, ref) {
  return !isDoSon75ml(productId) || doSon75mlRefs[productId].includes(ref);
}
