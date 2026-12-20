'use client';

import { useId, useState, useSyncExternalStore } from 'react';
import type { BenefitReportBenefit } from '@/lib/benefit-report-generator';
import { benefitDay, benefitPeriodLabel, untilNextBenefitDay } from '@/lib/benefit-period.mjs';

// The exported report can be several days old. Keep its dated entries intact for readers without JS.
function subscribeToDay(refresh: () => void) {
  let timer: number;
  function schedule() {
    window.clearTimeout(timer);
    timer = window.setTimeout(schedule, untilNextBenefitDay());
    refresh();
  }
  schedule();
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('pageshow', schedule);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', schedule);
    window.removeEventListener('pageshow', schedule);
  };
}

export function BenefitEventList({ benefits }: { benefits: BenefitReportBenefit[] }) {
  const [kind, setKind] = useState('전체');
  const [hideEnded, setHideEnded] = useState(false);
  const id = useId();
  const today = useSyncExternalStore(subscribeToDay, benefitDay, () => '');
  const kinds = [...new Set(benefits.map(b => b.type))];
  const matching = benefits.filter(b => kind === '전체' || b.type === kind)
    .map(benefit => ({ benefit, label: benefitPeriodLabel(benefit, today) }));
  const ended = matching.filter(row => row.label === '기간 종료').length;
  const visible = hideEnded ? matching.filter(row => row.label !== '기간 종료') : matching;

  return <>
    {benefits.length > 5 && <div style={{ margin: '16px 0' }}>
      <label htmlFor={id}>혜택 유형 </label>
      <select id={id} value={kind} onChange={event => setKind(event.target.value)} style={{ padding: 8, maxWidth: '100%' }}>
        <option value="전체">전체 ({benefits.length}개)</option>
        {kinds.map(value => <option key={value} value={value}>{value} ({benefits.filter(b => b.type === value).length}개)</option>)}
      </select>
    </div>}
    {(ended > 0 || hideEnded) && <label className="benefit-expiry-filter">
      <input type="checkbox" checked={hideEnded} onChange={event => setHideEnded(event.target.checked)} />
      종료된 행사 숨기기 ({ended}개)
    </label>}
    <p className="section-copy" aria-live="polite">
      {hideEnded && !visible.length ? '선택한 행사가 모두 종료됐습니다.' : `${visible.length}개 행사`}
    </p>
    <div className="benefit-link-list benefit-events">{visible.map(({ benefit, label }) => {
      const [period, ...notes] = benefit.description.split(' · ');
      const terms = notes.filter(note => note && !note.endsWith('목록 확인') && !note.startsWith('공식 목록에서 행사명') && !note.startsWith('대상 회원·최소 결제액')).join(' · ');
      return <a key={`${benefit.url}-${benefit.title}`} className="benefit-link-item" href={benefit.url} target="_blank" rel="noreferrer">
        <span className="benefit-link-copy">
          <strong>{label && <><span className={`status-chip ${label === '오늘 종료 예정' ? 'is-limited' : 'is-soft'}`}>{label}</span>{' '}</>}{benefit.title}</strong>
          {terms ? <span>{terms}</span> : <small>추가 조건 미확인</small>}
          <small>{benefit.type} · {period}</small>
        </span>
        <span className="text-link">공식 행사</span>
      </a>;
    })}</div>
  </>;
}
