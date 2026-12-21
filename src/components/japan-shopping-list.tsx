'use client';

import { useState, useSyncExternalStore } from 'react';
import { ArrowUpRight, Check, Copy, Minus, Plus, ShoppingBag } from 'lucide-react';
import { JapanShoppingLink } from './japan-shopping-link';
import { JapanGuidePhoto } from './japan-guide-photo';
import catalog from '@/lib/japan-shopping-list.json';
import styles from './japan-shopping-list.module.css';

const key = 'dfmoa.japan-shopping.v1';
const categories = [...new Set(catalog.items.map(item => item.category))];
const currency = (amount: number) => amount.toLocaleString('ko-KR');
type Counts = Record<string, number>;

function readList() {
  try { return localStorage.getItem(key) ?? '{}'; }
  catch { return '{}'; }
}
function subscribe(refresh: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === key) refresh();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(key, refresh);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(key, refresh);
  };
}
function parseCounts(raw: string): Counts {
  const counts: Counts = {};
  try {
    const data = JSON.parse(raw);
    for (const { id } of catalog.items) {
      const n = data?.[id];
      if (Number.isInteger(n) && n > 0 && n <= 99) counts[id] = n;
    }
  } catch { return {}; }
  return counts;
}

export function JapanShoppingList({ rate, rateDate }: { rate: number; rateDate: string }) {
  const raw = useSyncExternalStore(subscribe, readList, () => '{}');
  const [temporary, setTemporary] = useState<string>();
  const counts = parseCounts(temporary ?? raw);
  const [category, setCategory] = useState(categories[0]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [manualCopy, setManualCopy] = useState('');
  const [copied, setCopied] = useState('');
  const selected = catalog.items.filter(item => counts[item.id]);
  const quantity = selected.reduce((sum, item) => sum + counts[item.id], 0);
  const total = selected.reduce((sum, item) => sum + counts[item.id] * item.yen, 0);
  const amount = (yen: number) => `${currency(yen)}엔 · 약 ${currency(Math.round(yen * rate))}원`;
  const memo = ['일본 쇼핑리스트', ...selected.map(item =>
    `${item.name} (${item.japanese}) · ${item.pack} × ${counts[item.id]} · ${currency(item.yen * counts[item.id])}엔`),
    `참고가 합계 ${amount(total)}`, `가격 자료 ${catalog.checked} · 환율 ${rateDate}`].join('\n');

  function update(id: string, n: number) {
    const next = parseCounts(temporary ?? readList());
    if (n > 0) next[id] = Math.min(n, 99);
    else delete next[id];
    const data = JSON.stringify(next);
    try {
      localStorage.setItem(key, data);
      setTemporary(undefined);
      window.dispatchEvent(new Event(key));
    } catch { setTemporary(data); }
    setManualCopy('');
    setCopied('');
  }
  async function copyList() {
    try {
      await navigator.clipboard.writeText(memo);
      setCopied(memo);
      setManualCopy('');
    } catch { setManualCopy(memo); }
  }

  return <section id="japan-shopping-list" aria-labelledby="shopping-list-title" className={styles.list}>
    <h2 id="shopping-list-title">일본에서 사 올 만한 선물 {catalog.items.length}가지</h2>
    <p className={styles.note}>사진을 누르면 상품과 일본어 이름, 포장 단위를 크게 볼 수 있어요. 담은 상품은 일본어가 포함된 메모로 복사할 수 있어요.</p>
    <div className={styles.basket}>
      <div aria-live="polite" aria-atomic="true">
        <strong><ShoppingBag aria-hidden size={18} /> {selected.length}종 · 총 {quantity}개</strong>
        <span>{total ? amount(total) : '상품을 담으면 예상 금액을 볼 수 있어요.'}</span>
      </div>
      <button type="button" aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)}>
        {savedOnly ? '목록으로 돌아가기' : '담은 상품 보기'}
      </button>
    </div>
    <p className={styles.caption}>일본 공식몰·제조사 참고가 {catalog.checked} 확인 · 100엔당 {(rate * 100).toFixed(2)}원 ({rateDate}, ECB 기준). 매장별 가격과 재고, 포장 디자인은 다를 수 있어요. 환급과 카드 수수료는 제외했어요.</p>
    {savedOnly ? <div className={styles.tools}>
      {!quantity ? <p>담은 상품이 없어요. 목록에서 원하는 상품을 담아 보세요.</p> : <>
        <p>{temporary !== undefined ? '이 목록은 새로고침하면 사라져요. 메모로 복사해 두세요.' : '목록은 이 브라우저에 저장돼요.'}</p>
        <button type="button" onClick={copyList}>
          {copied === memo ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
          {copied === memo ? '복사 완료' : '일본어 포함 메모 복사'}
        </button>
        {manualCopy === memo && <label>아래 메모를 선택해서 복사하세요.
          <textarea readOnly rows={5} value={memo} onFocus={event => event.target.select()} />
        </label>}
      </>}
    </div> : <div className={styles.filters} role="group" aria-label="쇼핑 품목">
      {categories.map(group => <button type="button" key={group} aria-pressed={category === group}
        onClick={() => setCategory(group)}>{group}</button>)}
    </div>}
    {categories.map(group => {
      const items = (savedOnly ? selected : catalog.items).filter(item => item.category === group);
      if (!items.length) return null;
      return <div key={group} className={!savedOnly && category !== group ? styles.inactive : undefined}>
        <h3 className={savedOnly ? styles.groupTitle : styles.staticTitle}>{group}</h3>
        <ul className={styles.rows}>
          {items.map(item => {
            const n = counts[item.id] ?? 0;
            return <li key={item.id} className={styles.item}>
              <JapanGuidePhoto className={styles.thumbnail} src={item.image} alt={item.name + ' ' + item.pack}
                name={item.name} japanese={item.japanese} pack={item.pack} source={item.imageSource ?? item.url} />
              <div className={styles.product}>
                <h4>{item.name}</h4>
                <span lang="ja">{item.japanese}</span>
                <p>{item.tip}</p>
                <JapanShoppingLink kind="official" source="japan_shopping_checklist" product={item.id} href={item.url}>
                  공식 자료<span className={styles.sr}> · {item.name}</span><ArrowUpRight aria-hidden size={15} />
                </JapanShoppingLink>
              </div>
              <div className={styles.cost}>
                <strong>{currency(item.yen)}엔</strong>
                <span>{item.pack}</span>
                <div className={styles.controls}>
                  {n ? <>
                    <button type="button" aria-label={item.name + (n === 1 ? ' 담기 취소' : ' 수량 줄이기')} onClick={() => update(item.id, n - 1)}><Minus aria-hidden size={16}/></button>
                    <span>{n}</span>
                    <button type="button" aria-label={item.name + ' 수량 늘리기'} disabled={n === 99} onClick={() => update(item.id, n + 1)}><Plus aria-hidden size={16}/></button>
                  </> : <button type="button" aria-label={item.name + ' 담기'} onClick={() => update(item.id, 1)}><Plus aria-hidden size={16}/>담기</button>}
                </div>
              </div>
            </li>;
          })}
        </ul>
      </div>;
    })}
  </section>;
}
