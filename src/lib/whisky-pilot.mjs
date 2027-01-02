export const SHINSEGAE_HOME = "https://www.ssgdfs.com/kr/main/initMain";

// Retailer listing IDs for the two standard bottles in the comparison trial.
export const whiskyPilot = {
  p25: {
    brand: "발렌타인",
    title: "발렌타인 21년 700ml",
    shillaTitle: "발렌타인 21년 700ml",
    shillaSku: "046131000043",
    shillaRef: "21YO RESTAGE",
    shillaCode: "5068647",
    shillaUrl: "https://www.shilladfs.com/estore/kr/ko/b/ballantine",
    ssgCode: "102487200028",
  },
  p26: {
    brand: "조니워커",
    title: "조니워커 블루라벨 750ml",
    shillaTitle: "조니워커 블루 750ml",
    shillaSku: "046331000002",
    shillaRef: "JW BLUE 75CL",
    shillaCode: "287148",
    shillaUrl: "https://www.shilladfs.com/estore/kr/ko/b/johnniewalker",
    ssgCode: "102447200008",
  },
};

export function pilotBottle(productId) {
  return Object.hasOwn(whiskyPilot, productId) ? whiskyPilot[productId] : undefined;
}

// This listing is verified for Shilla only, outside the two-store pilot.
export const royalSaluteShilla = {
  brand: "로얄살루트",
  shillaTitle: "로얄살루트 21년 700ml",
  shillaSku: "110231000020",
  shillaCode: "5081230",
  shillaUrl: "https://www.shilladfs.com/estore/kr/ko/b/royalsalute",
};
