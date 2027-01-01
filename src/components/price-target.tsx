"use client";

import { useState } from "react";
import { parseCheckoutAmount } from "@/lib/checkout-comparison.mjs";
import { saveTarget } from "@/lib/retention-storage";
import { validAmount } from "@/lib/purchase-comparison";
import { type Product } from "@/lib/site-data";
import { useFavoriteProducts } from "./product-actions";
import Link from "./app-link";
import styles from "./price-target.module.css";

const won = (n:number) => n.toLocaleString("ko-KR")+"원";
export function PriceTarget({product, price, list = false}: {product:Product;price?:number;list?:boolean}) {
  const favorite = useFavoriteProducts().find(row=>row.slug===product.slug);
  const target = favorite?.targetKrw;
  const [draft,setDraft] = useState<string|null>(null);
  const [error,setError] = useState("");
  const id = "goal-"+product.id;
  function save(remove:boolean) {
    const amount = remove ? undefined : parseCheckoutAmount(draft ?? "");
    if (!remove && !validAmount(amount)) return setError("1원부터 9,999,999,999원까지 정수로 입력하세요.");
    if (!saveTarget(product,amount ?? undefined)) return setError("이 브라우저에 저장할 수 없습니다. 사이트 저장 권한을 확인하세요.");
    setError("");
    setDraft(null);
  }
  return <div className={styles.target} data-nosnippet="" data-target={product.id}>
    {target && <p role="status"><strong>목표가 {won(target)}</strong> · {!validAmount(price)
      ? "공개가 확인 대기" : price > target ? won(price-target)+" 더 내려야 해요"
      : price === target ? "목표가와 같아요" : "목표보다 "+won(target-price)+" 낮아요"}</p>}
    {draft === null ? <div className={styles.actions}>
      <button type="button" onClick={()=>setDraft(target?.toLocaleString("ko-KR") ?? "")}>{target ? "목표가 수정" : "목표가 설정"}</button>
      {target && <button type="button" onClick={()=>save(true)}>목표가 삭제</button>}
      {!list && target && <Link href="/favorites">관심상품에서 보기</Link>}
    </div> : <>
      <label htmlFor={id}>희망 공개가 (원)</label>
      <div className={styles.actions}>
        <input autoComplete="off" id={id} type="text" inputMode="numeric" value={draft}
          placeholder="목표 금액" aria-invalid={!!error} onFocus={e=>e.target.select()}
          onChange={e=>{setDraft(e.target.value);setError("");}}
          onKeyDown={e=>{if (e.key==="Enter"&&!e.nativeEvent.isComposing) save(false);}}/>
        <button type="button" onClick={()=>save(false)}>저장</button>
        <button type="button" onClick={()=>{setError("");setDraft(null);}}>취소</button>
      </div>
      <small>{favorite ? "이 브라우저의 관심상품에 저장합니다." : "저장하면 이 브라우저의 관심상품에 추가됩니다."} 쿠폰 적용 전 공개가 기준입니다. 외부 알림은 보내지 않습니다.</small>
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
