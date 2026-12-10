export type WhiskyLocale = "en" | "ja" | "zh";
type Translation = Record<WhiskyLocale, string>;

export const internationalWhiskies: Partial<Record<string, { name: Translation; specification: Translation }>> = {
  p25: {
    name: { en: "Ballantine’s 21 Year Old 700ml", ja: "バランタイン21年 700ml", zh: "百龄坛21年 700ml" },
    specification: {
      en: "One standard 700ml bottle. Match the label at checkout; Malbon editions and Glenburgie are separate bottlings.",
      ja: "通常版700ml・1本の比較です。注文時はラベルを確認してください。マルボン限定版とグレンバーギーは別商品です。",
      zh: "比较对象为标准版700毫升单瓶。下单时请核对酒标，Malbon联名版和格兰伯吉属于其他酒款。",
    },
  },
  p26: {
    name: { en: "Johnnie Walker Blue Label 750ml", ja: "ジョニーウォーカー ブルーラベル 750ml", zh: "尊尼获加蓝牌 750ml" },
    specification: {
      en: "Compare the standard 750ml Blue Label. Blue Label Ice Chalet, Xordinaire and limited-edition bottles have separate listings.",
      ja: "ブルーラベル通常版750ml・1本が対象です。アイスシャレー、エグゾーディネア、限定ボトルは別商品です。",
      zh: "比较对象为蓝牌标准版750毫升单瓶。Ice Chalet、Xordinaire及限定版均为其他酒款。",
    },
  },
  p29: {
    name: { en: "Royal Salute 21 Year Old Signature Blend 700ml", ja: "ローヤルサルート21年 シグネチャーブレンド 700ml", zh: "皇家礼炮21年经典调和威士忌 700ml" },
    specification: {
      en: "One 700ml bottle of the Signature Blend. The Peated Blend also carries a 21-year age statement and has a separate price.",
      ja: "シグネチャーブレンド700ml・1本の比較です。同じ21年表記でもピーテッドブレンドは別商品です。",
      zh: "比较对象为经典调和款（Signature Blend）700毫升单瓶。同为21年的泥煤调和款单独定价。",
    },
  },
};

export const whiskyCopy = {
  en: {
    suffix: "Korea duty-free prices", home: "Korea duty-free shopping", prices: "Prices and collection",
    seller: "Seller", price: "Listed price", terms: "Purchase and pickup", online: "Order before departure. Confirm stock for your flight and collect at the designated counter.",
    cabin: "Buy and collect on board an eligible international flight. Check stock on your flight.", issue: "Dec 2026–Jan 2027 catalogue, p. 8",
    basis: "Online prices were recorded on Korean storefronts before login. Check membership discounts and stock for your departure. The in-flight price is from the dated Jeju Air catalogue.",
    airline: "Jeju Air", pickup: "Incheon Airport pickup guide", empty: "No comparable online price was verified for this bottle. Check the retailer for your departure date.",
    flightSummary: "Compare Korean online duty-free and Jeju Air in-flight prices. Check bottle size, price dates and where to collect your purchase.",
  },
  ja: {
    suffix: "韓国の免税価格", home: "韓国の免税ショッピング", prices: "販売価格と受取方法",
    seller: "販売店", price: "表示価格", terms: "購入・受け取り", online: "出国前に注文し、出国日に指定の引渡場で受け取ります。搭乗日の在庫をご確認ください。",
    cabin: "対象の国際線で購入し、機内で受け取ります。在庫は搭乗便でご確認ください。", issue: "2026年12月～2027年1月号・8ページ",
    basis: "オンライン価格は韓国語サイトでのログイン前の確認額です。会員割引と搭乗日の在庫は販売店でご確認ください。機内価格にはチェジュ航空の掲載号を併記しています。",
    airline: "チェジュ航空", pickup: "仁川空港での受け取り方", empty: "比較できるオンライン価格は未確認です。出国日を指定して販売店でご確認ください。",
    flightSummary: "韓国のオンライン免税店とチェジュ航空の機内免税価格を比較。ボトルの容量、価格の確認時期、受取場所をご案内します。",
  },
  zh: {
    suffix: "韩国免税价格", home: "韩国免税购物", prices: "售价与提货方式",
    seller: "销售渠道", price: "标价", terms: "购买与提货", online: "出境前下单，出境当天到指定提货点领取。请按航班日期确认库存。",
    cabin: "在指定国际航班上购买并领取。请向所乘航班确认库存。", issue: "2026年12月～2027年1月刊，第8页",
    basis: "网上价格为韩国免税店韩文网站登录前的标价。会员优惠和出境当天的库存请向销售方确认。机上免税价格取自表中注明期数的济州航空目录。",
    airline: "济州航空", pickup: "仁川机场免税品提货指南", empty: "暂未核实这款酒可供比较的网上售价。请按出境日期到免税店查询。",
    flightSummary: "对比韩国网上免税店与济州航空机上免税价格，核对容量、价格记录日期及提货地点。",
  },
};

export function whiskyPageText(id: string, locale: WhiskyLocale) {
  const whisky = internationalWhiskies[id];
  if (!whisky) return;
  const copy = whiskyCopy[locale];
  const name = whisky.name[locale];
  return {
    title: `${name} · ${copy.suffix}`,
    description: `${name} — ${copy.flightSummary}`,
    specification: whisky.specification[locale],
  };
}
