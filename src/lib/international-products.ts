import { internationalProductIds } from "./international";
import { internationalWhiskies } from "./international-whisky";
import type { ShoppingLocale } from "./shopping-guides";
import type { Product } from "./site-data";

// Preserve the variant and model code when translating the catalogue.
const names: Record<string, { ja: string; zh: string; en?: string }> = {
  p1: { ja: "クリード アバントゥス 50ml", zh: "Creed 拿破仑之水 50ml" },
  p3: { ja: "雪花秀 ユンジョエッセンス 90ml", zh: "雪花秀润致焕活肌底精华露 90ml" },
  p9: { ja: "ディプティック ド ソン EDT 75ml", zh: "蒂普提克 杜桑淡香水 EDT 75ml" },
  p116: { ja: "ディプティック ド ソン EDP 75ml", zh: "蒂普提克 杜桑浓香水 EDP 75ml" },
  p117: { ja: "ディプティック ド ソン EDT 50ml", zh: "蒂普提克 杜桑淡香水 EDT 50ml" },
  p118: { ja: "ディプティック ド ソン EDT 100ml", zh: "蒂普提克 杜桑淡香水 EDT 100ml" },
  p10: { ja: "バイレード ブランシュ EDP 100ml", zh: "拜里朵 纯白之境 EDP 100ml" },
  p11: { ja: "ル ラボ サンタル 33 EDP 50ml", zh: "勒拉博 檀香 33 EDP 50ml" },
  p12: { ja: "ブルー ドゥ シャネル EDP 100ml", zh: "香奈儿蔚蓝男士浓香水 EDP 100ml" },
  p14: { ja: "トム フォード ウード・ウッド EDP 50ml", zh: "汤姆福特 乌木沉香 EDP 50ml" },
  p15: { ja: "メゾン マルジェラ レイジーサンデー モーニング 100ml", zh: "梅森马吉拉 慵懒周末 100ml" },
  p16: { ja: "ペンハリガン ハルフェティ EDP 100ml", zh: "潘海利根 黑玫瑰 EDP 100ml" },
  p17: { en: "Estée Lauder Advanced Night Repair 100ml", ja: "エスティ ローダー アドバンス ナイト リペア 100ml", zh: "雅诗兰黛 小棕瓶精华 100ml" },
  p18: { ja: "ランコム ジェニフィック 100ml", zh: "兰蔻 小黑瓶精华 100ml" },
  p20: { ja: "キールズ クリーム UFC 125ml", zh: "科颜氏 高保湿面霜 125ml" },
  p24: { ja: "イソップ レスレクション ハンドバーム 75ml", zh: "伊索 赋活芳香护手霜 75ml" },
  p32: { ja: "ドン・フリオ 1942 750ml", zh: "唐胡里奥 1942 750ml" },
  p42: { ja: "トゥミ アルファ ブラヴォ ナヴィゲーション ブラック", zh: "途明 Alpha Bravo Navigation 黑色双肩包" },
  p67: { ja: "スワロフスキー スワン ネックレス CZWH/RHS", zh: "施华洛世奇 天鹅项链 CZWH/RHS" },
  p71: { en: "CheongKwanJang Everytime Royal 30 sticks", ja: "正官庄 エブリタイム ロイヤル 30包", zh: "正官庄 Everytime Royal 30条" },
  p74: { en: "Solgar Vitamin D3 1000 IU 90 tablets", ja: "ソルガー ビタミンD3 1000 IU 90粒", zh: "Solgar 维生素D3 1000 IU 90粒" },
  p81: { en: "Godiva Gold Collection 15 pieces", ja: "ゴディバ ゴールドコレクション 15粒", zh: "歌帝梵 金装巧克力 15颗" },
  p92: { ja: "ソニー ヘッドホン WH-1000XM5", zh: "索尼 头戴式耳机 WH-1000XM5" },
  p101: { en: "Sony WF-1000XM5 earbuds", ja: "ソニー イヤホン WF-1000XM5", zh: "索尼 入耳式耳机 WF-1000XM5" },
  p102: { en: "Sony WH-CH720N headphones", ja: "ソニー ヘッドホン WH-CH720N", zh: "索尼 头戴式耳机 WH-CH720N" },
  p103: { en: "GNC Mega Men Sport 180 tablets", ja: "GNC メガメン スポーツ 180粒", zh: "GNC 男士运动复合维生素 180粒" },
  p104: { en: "Ray-Ban 0RB2016601/31", ja: "レイバン サングラス 0RB2016601/31", zh: "雷朋 太阳镜 0RB2016601/31" },
  p105: { en: "Sandro SD6083-1 001 54", ja: "サンドロ サングラス SD6083-1 001 54", zh: "Sandro 太阳镜 SD6083-1 001 54" },
  p106: { en: "Tom Ford TF-891-K-5901A", ja: "トム フォード サングラス TF-891-K-5901A", zh: "汤姆福特 太阳镜 TF-891-K-5901A" },
  p107: { en: "St. Scott Brenta Rose ST5088RRBR", ja: "セントスコット ブレンタ ローズ ST5088RRBR", zh: "St. Scott Brenta 玫瑰色 ST5088RRBR" },
  p108: { en: "St. Scott Fribourg ST7120-SSS", ja: "セントスコット フリブール ST7120-SSS", zh: "St. Scott Fribourg ST7120-SSS" },
  p109: { en: "St. Scott Olivier Silver ST8005-SSB", ja: "セントスコット オリビエ シルバー ST8005-SSB", zh: "St. Scott Olivier 银色 ST8005-SSB" },
  p110: { en: "TUMI Alpha Bravo Search Black 232789D", ja: "トゥミ アルファ ブラヴォ サーチ ブラック 232789D", zh: "途明 Alpha Bravo Search 黑色 232789D" },
  p111: { en: "TUMI Alpha Bravo Dynamic Black 232782D", ja: "トゥミ アルファ ブラヴォ ダイナミック ブラック 232782D", zh: "途明 Alpha Bravo Dynamic 黑色 232782D" },
  p112: { en: "Swarovski Stilla Round White 5636712", ja: "スワロフスキー スティラ ラウンド ホワイト 5636712", zh: "施华洛世奇 Stilla 白色圆形 5636712" },
  p113: { en: "Swarovski Connexus Blue Pendant 5690042", ja: "スワロフスキー コネクサス ブルー ペンダント 5690042", zh: "施华洛世奇 Connexus 蓝色吊坠 5690042" },
  p114: { en: "Godiva Signature Napolitains 400g", ja: "ゴディバ シグネチャー ナポリタン 400g", zh: "歌帝梵 经典片装巧克力 400g" },
  p115: { en: "Godiva 72% Dark Carrés 36 pieces", ja: "ゴディバ カレ ダーク 72% 36枚", zh: "歌帝梵 72% 黑巧克力 36片" },
};

export function productName(product: Pick<Product, "id" | "displayName">, locale: ShoppingLocale) {
  return internationalWhiskies[product.id]?.name[locale] ?? names[product.id]?.[locale] ?? product.displayName;
}

export function localizedProductPath(product: Pick<Product, "id" | "slug">, locale: ShoppingLocale) {
  return (internationalProductIds.includes(product.id) ? "/" + locale : "") + "/product/" + product.slug;
}
