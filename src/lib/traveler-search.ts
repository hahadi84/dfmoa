import { productName } from "./international-products";
import type { Product } from "./site-data";

const aliases: Record<string, string> = {
  p1: "クリード アバンタス 克雷德 信仰 拿破仑",
  p3: "ソルファス 導入美容液 雪花秀润燥精华",
  p9: "딥티크 도손 ドソン オードトワレ 杜桑淡香水 蒂普提克 杜桑 eau de toilette",
  p116: "딥디크 도손 ドソン オードパルファン 杜桑浓香水 蒂普提克 杜桑 eau de parfum",
  p17: "ANR 小棕瓶 美容液",
  p20: "Kiehls キールズ ウルトラフェイシャルクリーム キールズUFCクリーム 契尔氏 高保湿霜",
  p25: "Ballantines 21 バランタイン 21年 百龄坛",
  p26: "Johnnie Walker Blue ジョニ青 ジョニーブルー 蓝方 蓝牌",
};

function clean(text: string) {
  return text.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f'’・-]/g, "")
    .replace(/毫升|ミリリットル/g, "ml").replace(/(\d)\s+(ml|g)\b/g, "$1$2");
}

export function searchTravelProducts(query: string, products: Product[]) {
  const tokens = clean(query).replace(/(\d+(?:\.\d+)?(?:ml|g))(?=\s|$|[^a-z])/g, " $1 ")
    .trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  return products.filter(product => {
    if (product.id === "p20" && /refill|詰め替え|リフィル|替换装|补充装|리필/i.test(query)) return false;
    const names = [product.displayName, productName(product, "en"), productName(product, "zh"),
      productName(product, "ja"), product.query, aliases[product.id] ?? ""];
    const searchable = clean(names.join(" ")).replace(/\s/g, "");
    const sizes = clean(product.displayName).match(/\d+(?:\.\d+)?(?:ml|g)\b/g) ?? [];
    return tokens.every(token => /^\d+(?:\.\d+)?(?:ml|g)$/.test(token)
      ? sizes.some(size => size === token)
      : searchable.includes(token));
  });
}
