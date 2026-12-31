'use client';

import { useId, useState } from 'react';
import type { BenefitReportBenefit } from '@/lib/benefit-report-generator';
import { benefitPeriodLabel } from '@/lib/benefit-period.mjs';
import { useBenefitDay } from './use-benefit-day';

export function BenefitEventList({ benefits, hideEndedInitially = false }: {
  benefits: BenefitReportBenefit[];
  hideEndedInitially?: boolean;
}) {
  const [kind, setKind] = useState('전체');
  const [hideEnded, setHideEnded] = useState(hideEndedInitially);
  const id = useId();
  const today = useBenefitDay();
  const kinds = [...new Set(benefits.map(b => b.type))];
  const rows = benefits.map(benefit => ({ benefit, label: benefitPeriodLabel(benefit, today) }));
  const available = hideEnded ? rows.filter(row => row.label !== '기간 종료') : rows;
  const visible = available.filter(({ benefit }) => kind === '전체' || benefit.type === kind);
  const ended = rows.filter(row => row.label === '기간 종료').length;

  return <>
    {benefits.length > 5 && <div style={{ margin: '16px 0' }}>
      <label htmlFor={id}>혜택 유형 </label>
      <select id={id} value={kind} onChange={event => setKind(event.target.value)} style={{ padding: 8, maxWidth: '100%' }}>
        <option value="전체">전체 ({available.length}개)</option>
        {kinds.map(value => <option key={value} value={value}>{value} ({available.filter(row => row.benefit.type === value).length}개)</option>)}
      </select>
    </div>}
    {ended > 0 && <label className="benefit-expiry-filter">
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
