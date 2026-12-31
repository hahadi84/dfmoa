'use client';

import { BenefitEventList } from '@/components/benefit-event-list';
import { useBenefitDay } from '@/components/use-benefit-day';
import { benefitCountLabel } from '@/lib/benefit-period.mjs';
import type latest from '../../../data/content/benefit-latest.json';
import sources from '@/lib/benefit-sources.json';

type Props = {
  events: typeof latest.benefits;
  failedStoreIds: string[];
  topic?: 'discounts' | 'points';
};

function eventType(event: Props['events'][number], topic: Props['topic']) {
  if (!topic) return event.category;
  if (topic === 'points') return '적립금·포인트';
  return /카드|페이|결제/.test(event.title) ? '카드·결제 할인' : '할인·쿠폰';
}

export function CurrentBenefitStores({ events, failedStoreIds, topic }: Props) {
  const withShortcuts = !topic;
  const today = useBenefitDay();
  const stores = sources.map(source => {
    const benefits = events.filter(event => event.storeId === source.storeId).map(event => ({
      title: event.title,
      url: event.url,
      type: eventType(event, topic),
      startDate: event.startDate,
      endDate: event.endDate,
      description: `${event.startDate} ~ ${event.endDate} · ${event.checkedAt} 목록 확인 · ${event.description}`,
    }));
    const failed = failedStoreIds.includes(source.storeId);
    return { ...source, benefits, failed, count: benefitCountLabel(benefits, today, failed) };
  });

  return <>
    <p className="section-copy">
      {today ? `${today} 한국 시간 기준으로 행사 기간이 남은 항목만 먼저 보여 드립니다.` : '수집 당시 확인한 행사 수입니다.'}
      {' '}실제 적용 여부는 공식 목록에서 확인하세요.
    </p>
    {withShortcuts && <nav aria-label="면세점별 혜택 바로가기" className="chip-row">
      {stores.map(store => <a key={store.storeId} className="text-link" href={`#benefits-${store.storeId}`}
        aria-label={`${store.name} ${store.count}`}>
        {store.name.replace(/면세점$/, '')} ({store.count})
      </a>)}
    </nav>}
    {stores.map(store => (
      <details key={store.storeId} className={withShortcuts ? 'surface-card' : 'guide-section'}
        style={withShortcuts ? { marginTop: 16, padding: 20 } : undefined}>
        <summary style={withShortcuts ? { cursor: 'pointer', fontWeight: 600 } : undefined}>
          {store.name} · {store.count}
        </summary>
        {/* Keep the hash target inside details so native navigation opens the store. */}
        <div id={`benefits-${store.storeId}`} className="benefit-store-target" tabIndex={-1}>
          {store.benefits.length ? <BenefitEventList benefits={store.benefits} hideEndedInitially /> : (
            <p className="section-copy">{store.failed
              ? '이번 점검에서 행사 목록을 불러오지 못했습니다. 공식 목록에서 확인하세요.'
              : '수집한 목록에 해당하는 행사가 없습니다.'}</p>
          )}
          <a className="text-link" href={store.url} target="_blank" rel="noreferrer">{store.name} 공식 혜택 목록</a>
        </div>
      </details>
    ))}
  </>;
}
