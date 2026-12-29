import { Phone } from "lucide-react";
import { AdBanner } from "@/components/ad-banner";
import { GimhaeOfficialLink } from "@/components/gimhae-official-link";
import { BusanCatalogLink, ShoppingNextSteps } from "@/components/shopping-actions";
import { busanCopy, jaGimhaePickup } from "@/lib/busan-guides";
import styles from "./gimhae-pickup-guide.module.css";

const counters = [
  {
    store: "shilla", name: "新羅免税店", location: "出国審査を出て右手の奥",
    timing: "受け取りの目安は出発の1〜2時間前です。営業時間の記載がないため、早朝・夜間は事前に窓口へご確認ください。",
    phone: "+82-51-941-9356", label: "新羅の引渡場",
  },
  {
    store: "lotte", name: "ロッテ免税店", location: "12・13番ゲートの向かい",
    timing: "営業時間は6:00〜22:00が目安です。当日の運航状況で変わります。出発の1時間前までに窓口へお越しください。",
    phone: "+82-51-941-6356", label: "ロッテの引渡場",
  },
] as const;

export function GimhaePickupGuide() {
  const t = busanCopy.ja;
  const [title, subtitle] = t.airport.split("｜");
  return <article className={styles.page} lang="ja">
    <div className="container intl-reading">
      <header>
        <h1>{title} <span>{subtitle}</span></h1>
        <p>{t.flight}</p>
      </header>

      <div className={styles.counters}>
        {counters.map(counter => <section key={counter.store} aria-label={counter.name}>
          <h2>{counter.name}</h2>
          <p className={styles.location}>{counter.location}</p>
          <p>{counter.timing}</p>
          <div className={styles.actions}>
            <GimhaeOfficialLink store={counter.store} purpose="pickup">{counter.label}</GimhaeOfficialLink>
            <a href={`tel:${counter.phone.replaceAll("-", "")}`} aria-label={`${counter.name}の引渡場に電話 ${counter.phone}`}>
              <Phone size={15} aria-hidden />{counter.phone}
            </a>
          </div>
        </section>)}
      </div>

      <p className={styles.note}>時刻は韓国時間です。公式案内では「金海空港」か「金海国際空港」を選び、当日は引換券と現地の案内を優先してください。</p>
      <noscript>ロッテはカスタマーセンターで「受取りカウンター」または「ご注文締め切り時間」を選んでください。</noscript>
      <section className={styles.directions}>
        <h2>係員に場所を聞くとき</h2>
        <p lang="ko">인터넷 면세점에서 산 물건을 찾으려고 해요. 인도장이 어디예요?</p>
        <p>ネットで注文した免税品を受け取るカウンターはどこですか？</p>
      </section>

      <section className={styles.orders}>
        <h2>{t.airportQ}</h2>
        <p>受け取りには注文者本人のパスポート原本と搭乗券が必要です。引換券もすぐに出せるようにしておきましょう。</p>
        {t.rows.map(([name, deadline, voucher, store]) => <section key={store}>
          <h3>{name}</h3>
          <div>
            <p>{voucher}</p>
            <p>{deadline}</p>
            {store === "shilla" ?
              <GimhaeOfficialLink store="shilla" purpose="order">新羅の注文手順と引換券を確認</GimhaeOfficialLink>
              : <>
                <p className={styles.example}><strong>午前10時発の例</strong>　ロッテの締め切り表では、釜山店の在庫は前日18:30、統合物流センターの在庫は前日20:00までです。同じ便でも商品ごとに注文画面で確認してください。</p>
                <GimhaeOfficialLink store="lotte" purpose="order">ロッテの注文締め切りを確認</GimhaeOfficialLink>
              </>}
          </div>
        </section>)}
      </section>
      <p>{t.distinction}</p>
      <p className={styles.note}>新羅・ロッテの公式案内を確認した日　<time dateTime={jaGimhaePickup.checkedAt}>{jaGimhaePickup.checkedAt}</time></p>
      <nav className="intl-section-nav"><BusanCatalogLink locale="ja">{t.compare}</BusanCatalogLink></nav>
      <AdBanner placement="results"/>
      <ShoppingNextSteps locale="ja"/>
    </div>
  </article>;
}
