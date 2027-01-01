import { ArrowRight, ExternalLink } from "lucide-react";
import styles from "./serum-guide.module.css";

const options = [
  { key: "A", name: "단품", size: "100ml × 1병", total: "100ml", number: "20000729161" },
  { key: "B", name: "듀오", size: "100ml × 2병", total: "200ml", number: "20000729163" },
];

export function SerumGuide({ openPacks }: { openPacks: () => void }) {
  return <section className={styles.guide} id="serum-guide" aria-labelledby="serum-title">
    <h2 id="serum-title">갈색병 단품과 듀오, 얼마나 다를까요?</h2>
    <div className={styles.options}>
      {options.map(item => <div key={item.number}>
        <strong>{item.key} · {item.name}</strong>
        <span>{item.size} · 총 {item.total}</span>
        <a href={"https://kor.lottedfs.com/kr/product/productDetail?prdNo=" + item.number}
          aria-label={"롯데면세점 " + item.name + " 구성 확인"} target="_blank" rel="noopener noreferrer">
          롯데면세점 구성 확인 <ExternalLink size={14} aria-hidden />
        </a>
      </div>)}
    </div>
    <p>한 병만 필요하면 결제 총액을, 두 병을 모두 쓸 계획이면 200ml 기준 금액을 비교하세요.
      쿠폰이 한 번만 적용되면 단품을 두 병 담은 장바구니 금액을 A에 넣고 수량도 2로 바꾸세요.</p>
    <div className={styles.actions}>
      <button type="button" onClick={openPacks} aria-controls="checkout-body">
        용량·세트 계산기 열기 <ArrowRight size={16} aria-hidden />
      </button>
      <small>구성 확인 2027. 1. 1. · 재고는 상품별로 확인</small>
    </div>
  </section>;
}
