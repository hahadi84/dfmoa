import type { ShoppingLocale } from "./shopping-guides";
import { travelerCopy } from "./traveler-locales";
import { englishStores } from "./international";

export const market = {
  en: {
    title: "Korea duty‑free prices", subtitle: "Check prices at Lotte, Shilla, Shinsegae and Hyundai.",
    search: "Search", placeholder: "Brand, product or size", empty: "No match. Try the brand or check the size.",
    results: "Search results", clear: "Clear search", menu: "Shopping guides", home: "Home",
    shortcuts: ["Royal Salute 21", "ANR 100ml", "Kiehl’s 125ml"],
    popular: "Popular products", mixed: "Popular & recent prices", latest: "Recent prices", sort: "Sort products", rank: "Popular first", low: "Low price", recent: "Latest",
    add: "Save", remove: "Remove from saved", saved: "Saved", history: "Recently viewed",
    noSaved: "Use the star next to a product to save it here.",
    observed: "Last checked", current: "Korean duty-free prices", lowest: "Lowest price", highest: "Highest price", spread: "Difference",
    unavailable: "No recent price", failure: "Couldn’t refresh prices. Check the dates on saved prices.",
    stores: "stores", single: "1 store", reference: "Product code", member: "Conditional price after sign-in",
    source: "Korean listing", visit: "Visit store", review: "Earlier check", alternate: "Other concentration",
    notice: "Prices were checked on Korean sites before login. Confirm your final price and stock with the retailer.",
    noPrice: "No price has been confirmed. Use the official websites below.",
    products: "Browse by category", category: "Category", all: "All products", currency: "Currency", approx: "Approx. ",
    krw: "KRW", usd: "USD", jpy: "JPY (estimate)", fx: "Estimated from the won price. Card fees are excluded.",
    expand: "Show all products", korean: "Details in Korean", detail: "View details",
    categories: { perfume: "Fragrance", beauty: "Beauty", liquor: "Spirits", electronics: "Electronics", watch: "Watches",
      fashion: "Fashion", jewelry: "Jewelry", food: "Food", health: "Supplements", eyewear: "Eyewear" },
  },
  ja: {
    title: "韓国免税店の比較", subtitle: "ロッテ・新羅・新世界・現代の免税価格を確認できます。",
    search: "検索", placeholder: "ブランド、商品名、容量", empty: "該当する商品がありません。ブランド名や容量をご確認ください。",
    results: "検索結果", clear: "検索をクリア", menu: "買い物ガイド", home: "ホーム",
    shortcuts: ["ローヤルサルート21年", "ANR 100ml", "キールズ 125ml"],
    popular: "人気商品の免税価格", mixed: "人気商品・最近の免税価格", latest: "最近の免税価格", sort: "並べ替え", rank: "人気順", low: "安い順", recent: "確認日時順",
    add: "お気に入りに追加", remove: "お気に入りから削除", saved: "お気に入り", history: "最近見た商品",
    noSaved: "商品にある星を押すと、ここに保存されます。",
    observed: "確認価格", current: "韓国免税店の確認価格", lowest: "最安値", highest: "最高値", spread: "価格差",
    unavailable: "最近の価格未確認", failure: "価格を更新できませんでした。保存された価格の確認日時をご確認ください。",
    stores: "店舗", single: "1店舗", reference: "品番", member: "ログイン後の条件付き価格",
    source: "韓国語の出典", visit: "公式サイト", review: "以前の確認価格", alternate: "別の濃度を確認",
    notice: travelerCopy.ja.notice, noPrice: "直近の公開価格は未確認です。各免税店の公式サイトでご確認ください。",
    products: "カテゴリー別の免税価格", ...catalogLabels("ja"), expand: "すべて表示", korean: "詳細は韓国語", detail: "詳細を見る",
    categories: { perfume: "香水", beauty: "コスメ", liquor: "お酒", electronics: "家電", watch: "時計",
      fashion: "ファッション", jewelry: "ジュエリー", food: "食品", health: "健康食品", eyewear: "アイウェア" },
  },
  zh: {
    title: "韩国免税店比价", subtitle: "查看乐天、新罗、新世界和现代免税店的公开价格。",
    search: "搜索", placeholder: "品牌、商品名或容量", empty: "没有匹配的商品。请尝试品牌名或检查规格。",
    results: "搜索结果", clear: "清除搜索", menu: "购物指南", home: "首页",
    shortcuts: ["皇家礼炮21年", "小棕瓶 100ml", "科颜氏 125ml"],
    popular: "热搜商品免税价", mixed: "热搜商品与近期免税价", latest: "近期免税价", sort: "商品排序", rank: "热搜优先", low: "价格从低到高", recent: "最近确认",
    add: "加入收藏", remove: "取消收藏", saved: "收藏", history: "最近浏览",
    noSaved: "点击商品旁的星标即可收藏。",
    observed: "最近确认价", current: "韩国免税店公开价", lowest: "最低价", highest: "最高价", spread: "差价",
    unavailable: "暂无近期价格", failure: "价格更新失败，请核对已保存价格的确认时间。",
    stores: "家免税店", single: "1家免税店", reference: "货号", member: "登录后符合条件的优惠价",
    source: "韩文价格来源", visit: "前往官网", review: "历史确认价", alternate: "查看其他浓度",
    notice: travelerCopy.zh.notice, noPrice: "近期没有确认到公开价，请前往下方免税店官网查询。",
    products: "按分类查看免税价", ...catalogLabels("zh"), expand: "查看全部商品", korean: "韩文详情", detail: "查看详情",
    categories: { perfume: "香水", beauty: "美妆", liquor: "酒类", electronics: "电子产品", watch: "腕表",
      fashion: "时尚", jewelry: "珠宝", food: "食品", health: "保健品", eyewear: "眼镜" },
  },
};

function catalogLabels(locale: "ja" | "zh") {
  const { category, all, currency, approx, krw, usd, jpy, fx } = travelerCopy[locale];
  return { category, all, currency, approx, krw, usd, jpy, fx };
}

export function marketStores(locale: ShoppingLocale) {
  return locale === "en" ? englishStores : travelerCopy[locale].stores;
}
