import { useState } from "react";
import Link from "./app-link";
import { formatKrw, getStoreById } from "@/lib/site-data";
import { formatObservationTime } from "@/lib/observation-policy.mjs";
import { gapBetween, type BoardRow } from "@/lib/compare-board";
import { jejuWhiskyCatalogue } from "@/lib/whisky-comparison-sources";
import styles from "./comparison-board.module.css";

function PriceLink({ row }: { row: BoardRow }) {
  const quote = row.quotes[0];
  return <Link className={styles.guideRow} href={"/product/" + row.slug}>
    <span>{row.name}<small>{getStoreById(quote.storeId)?.shortName} · {formatObservationTime(quote.observedAt).slice(5)} 확인</small></span>
    <strong>{formatKrw(row.price)}{row.tenMl && <small>10ml당 {formatKrw(row.tenMl)}</small>}</strong>
  </Link>;
}

function DomesticCheck({ items }: { items: BoardRow[] }) {
  const [chosen, setChosen] = useState("");
  const [text, setText] = useState("");
  const selected = items.find(item => item.id === chosen) ?? items[0];
  const amount = Number(text.replaceAll(",", ""));
  const valid = /^\d{1,9}$/.test(text) || /^\d{1,3}(,\d{3}){1,2}$/.test(text);
  const difference = selected ? amount - selected.price : 0;
  return <article id="beauty" className={styles.panel}>
    <h2>화장품 국내가와 면세가 비교</h2>
    <p>같은 용량의 단품을 선택하고 배송비와 쿠폰을 반영한 국내 결제액을 입력하세요. 키엘은 본품과 리필을, 갈색병은 단품과 두 병 세트를 구분하세요.</p>
    {selected ? <>
      <div className={styles.fields}>
        <label>상품 선택<select value={selected.id} onChange={e => {setChosen(e.target.value); setText("");}}>
          {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label>국내 결제액(원)<input inputMode="numeric" value={text} placeholder="금액 입력" maxLength={11}
          onChange={e => setText(e.target.value.trim())} /></label>
      </div>
      <PriceLink row={selected} />
      <p className={styles.answer} role="status">{!text ? "면세점의 로그인 전 표시가와 차액을 계산합니다."
        : !valid || amount < 1 ? "국내 결제액을 원 단위로 입력하세요."
        : !difference ? "입력한 국내 결제액과 면세점 표시가가 같습니다."
        : (difference > 0 ? "면세점 표시가가 " : "국내 결제액이 ") + formatKrw(Math.abs(difference)) + " 낮습니다."}</p>
    </> : <Link href="/category/beauty">최근 비교 가능한 가격이 없습니다. 뷰티 상품 보기</Link>}
    <p className={styles.hint}>국내 결제액은 이 화면에서만 사용합니다. 면세점의 추가 할인과 카드 수수료는 포함하지 않습니다.</p>
  </article>;
}

export function ComparisonGuides({ rows, now }: { rows: BoardRow[]; now: number }) {
  const find = (id: string) => rows.find(item => item.id === id);
  const whiskies = rows.filter(row => ["p25", "p29"].includes(row.id));
  const whiskyGap = gapBetween(find("p25"), find("p29"));
  const doSon = rows.filter(row => row.id === "p117" || row.id === "p118").sort((a,b) => a.id.localeCompare(b.id));
  const sizeGap = gapBetween(find("p117"), find("p118"));
  const perfumes = rows.filter(item => item.tenMl).sort((a, b) => a.tenMl! - b.tenMl!).slice(0, 10);
  const beauty = rows.filter(item => item.category === "beauty");
  const onBoard = now >= Date.parse("2026-12-01T00:00:00+09:00") && now < Date.parse("2027-02-01T00:00:00+09:00");
  return <>
    <section className={styles.guideGrid} aria-label="상품별 비교 가이드">
      <article id="whisky" className={styles.panel}>
        <h2>발렌타인 21년과 로얄살루트 21년</h2>
        <p>발렌타인은 일반판, 로얄살루트는 시그니처 블렌드로 각각 700ml 한 병을 비교합니다. 글렌버기와 폴로 에디션은 별도 상품입니다.</p>
        {whiskies.map(row => <PriceLink row={row} key={row.id} />)}
        <p className={styles.answer}>{whiskyGap == null ? "두 상품 모두 비슷한 시각에 확인한 가격이 있을 때 차액을 표시합니다."
          : whiskyGap === 0 ? "두 상품의 가장 낮은 표시가가 같습니다."
          : (whiskyGap > 0 ? "발렌타인이 " : "로얄살루트가 ") + formatKrw(Math.abs(whiskyGap)) + " 낮습니다."}</p>
        <Link href="/category/liquor">다른 위스키의 용량과 가격 보기</Link>
      </article>
      <article id="onboard" className={styles.panel}>
        <h2>인터넷면세점과 기내면세점 가격 비교</h2>
        <p>인터넷 주문은 출국 공항의 인도장과 주문 마감 시각을 확인하세요. 기내 판매가는 탑승편의 판매 여부와 재고를 확인한 뒤 비교하세요.</p>
        {onBoard && <>
          {(["p25", "p29"] as const).map(id => {
            const cabin = jejuWhiskyCatalogue[id].krw;
            const online = find(id);
            return <div className={styles.guideRow} key={id}>
              <span>{id === "p25" ? "발렌타인" : "로얄살루트"} 21년 700ml<small>온라인 {online ? formatKrw(online.price) : "미확인"}</small></span>
              <strong>기내 {formatKrw(cabin)}<small>{online ? cabin === online.price ? "동일 가격" :
                (cabin > online.price ? "온라인 " : "기내 ") + formatKrw(Math.abs(cabin - online.price)) + " 낮음" : "기내 가격만 확인"}</small></strong>
            </div>;
          })}
          <a href={jejuWhiskyCatalogue.url} target="_blank" rel="noreferrer">제주항공 2026년 12월~2027년 1월호 8쪽</a>
        </>}
        <p className={styles.hint}>기내 카탈로그는 적용 기간이 정해져 있어 온라인 면세점 가격 순위에서 제외합니다.</p>
      </article>
      <article id="sizes" className={styles.panel}>
        <h2>딥티크 도손 EDT 50ml와 100ml</h2>
        <p>한 병의 지출액과 10ml당 가격을 함께 보세요. 오 드 퍼퓸(EDP) 75ml는 농도가 달라 아래 계산에서 제외했습니다.</p>
        {doSon.map(row => <PriceLink row={row} key={row.id} />)}
        {sizeGap !== null && <p className={styles.answer}>추가 할인 전 기준으로 100ml 한 병은 50ml 두 병과{" "}
          {sizeGap === doSon[0].price ? "같은 가격입니다." : "비교해 " + formatKrw(Math.abs(doSon[0].price - sizeGap)) + (sizeGap < doSon[0].price ? " 저렴합니다." : " 비쌉니다.")}</p>}
        <Link href="/product/diptyque-do-son-edp-75ml">도손 EDP 75ml 별도 확인</Link>
      </article>
      <article id="creed" className={styles.panel}>
        <h2>크리드 어벤투스 50ml와 100ml</h2>
        <p>신세계면세점에서 2026년 12월 15일 두 용량 모두 일시품절로 표시됐습니다. 아래는 용량을 고를 때 참고할 당시 가격입니다.</p>
        <a className={styles.guideRow} href="https://www.ssgdfs.com/kr/goos/initDetailGoos?goos_cd=110370400011" target="_blank" rel="noreferrer">
          <span>EDP 50ml<small>품번 1105042</small></span><strong>₩399,450<small>10ml당 ₩79,890</small></strong></a>
        <a className={styles.guideRow} href="https://www.ssgdfs.com/kr/goos/initDetailGoos?goos_cd=110370400027" target="_blank" rel="noreferrer">
          <span>EDP 100ml<small>품번 1110042</small></span><strong>₩532,600<small>10ml당 ₩53,260</small></strong></a>
        <p>당시 100ml는 50ml보다 한 병에 133,150원 더 들고 10ml당 26,630원 낮았습니다. 코롱과 앱솔루는 비교에서 뺐습니다.</p>
        <Link href="/product/creed-aventus-50ml">어벤투스 50ml 판매처와 재입고 확인</Link>
      </article>
    </section>
    <div className={styles.guideGrid}>
      <section id="perfume" className={styles.panel}>
        <h2>면세 향수 10ml당 가격 비교</h2>
        <p>확인한 향수 중 10ml당 표시가가 낮은 순으로 최대 10개를 보여드립니다. 한 병 가격을 용량으로 나눈 뒤 10을 곱해 원 단위로 반올림했습니다.</p>
        {perfumes.map(item => <PriceLink key={item.id} row={item} />)}
        <Link href="/category/perfume">향수 전체 보기</Link>
      </section>
      <DomesticCheck key={beauty.map(item => item.id).join("-")} items={beauty} />
    </div>
  </>;
}
