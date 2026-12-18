"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Tickets } from "lucide-react";
import Link from "@/components/app-link";
import { useFareClock } from "@/components/use-fare-clock";
import {
  airlineIds, airlines, boundaries, eventTypes, initialFeed, listedEvents, newerFeed, periodText, type AirlineEvent,
} from "@/lib/airline-events";
import { trackEvent } from "@/lib/analytics";
import styles from "./events.module.css";

function Promotion({ item }: { item: AirlineEvent }) {
  const carrier = airlines[item.airline].name;
  return (
    <article className={styles.promotion}>
      <div className={styles.byline}>
        <strong>{carrier}</strong>
        <span>{item.type}</span>
        <time dateTime={item.checked}>{item.checked.replaceAll("-", ".")} 확인</time>
      </div>
      <h3>{item.title}</h3>
      <p>{item.target}</p>
      <dl>
        <div><dt>행사 기간</dt><dd>{periodText(item.period)}</dd></div>
        <div><dt>탑승 기간</dt><dd>{item.travel ? periodText(item.travel) : "공식 안내에서 확인"}</dd></div>
      </dl>
      <div className={styles.actions}>
        <details>
          <summary>적용 조건</summary>
          <p>{item.conditions}</p>
        </details>
        <a href={item.url} target="_blank" rel="noopener noreferrer"
          aria-label={carrier + " " + item.title + " 공식 안내 (새 창)"}
          onClick={() => trackEvent("flight_event_open", {
            carrier: item.airline, promotion_id: item.id, benefit_type: item.type,
          })}>
          공식 안내 <ExternalLink size={14} aria-hidden />
        </a>
      </div>
    </article>
  );
}

export function AirlinePromotions() {
  const [feed, setFeed] = useState(initialFeed);
  const deadlines = useMemo(() => boundaries(feed.events), [feed]);
  const now = useFareClock(deadlines);
  useEffect(() => {
    const controller = new AbortController();
    let lastAttempt = 0;
    async function refresh() {
      if (document.hidden || Date.now() - lastAttempt < 300000) return;
      lastAttempt = Date.now();
      try {
        const response = await fetch("/api/airline-events", {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
        });
        if (!response.ok) return;
        const incoming = await response.json();
        if (!controller.signal.aborted) setFeed(current => newerFeed(current, incoming));
      } catch {
        // Keep the last verified snapshot. Its per-event expiry still applies.
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 3600000);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const [carrier, setCarrier] = useState("");
  const [type, setType] = useState("");
  const current = now === null ? [] : listedEvents(now, feed.events);
  const matches = current.filter(item => (!carrier || item.airline === carrier) && (!type || item.type === type));
  return (
    <section className={styles.events} id="airline-events" aria-labelledby="airline-title">
      <header>
        <h2 id="airline-title"><Tickets size={22} aria-hidden />항공사 이벤트</h2>
        <Link href="/benefits">면세점 혜택 보기 →</Link>
      </header>
      <p>최근 7일 이내에 공식 공지에서 확인한 행사입니다. 기간은 한국 시간 기준이며 선착순 혜택은 일찍 끝날 수 있습니다. 계산기에는 할인액을 자동으로 반영하지 않습니다.</p>
      {now === null ? (
        <noscript><p>아래 항공사 공식 사이트에서 진행 중인 이벤트를 확인하세요.</p></noscript>
      ) : current.length === 0 ? (
        <p>현재 기간이 확인된 행사가 없습니다. 아래 항공사 공식 사이트에서 새 소식을 확인하세요.</p>
      ) : (
        <>
          <div className={styles.filters}>
            <select value={carrier} aria-label="항공사" onChange={e => setCarrier(e.target.value)}>
              <option value="">전체 항공사 ({current.length})</option>
              {airlineIds.map(id => (
                <option key={id} value={id}>{airlines[id].name} ({current.filter(item => item.airline === id).length})</option>
              ))}
            </select>
            <select value={type} aria-label="혜택 유형" onChange={e => setType(e.target.value)}>
              <option value="">전체 혜택</option>
              {eventTypes.map(kind => (
                <option key={kind} value={kind}>{kind} ({current.filter(item => (!carrier || item.airline === carrier) && item.type === kind).length})</option>
              ))}
            </select>
            <span role="status">{matches.length}건 · 마감 임박순</span>
            {(carrier || type) && <button type="button" onClick={() => { setCarrier(""); setType(""); }}>전체 보기</button>}
          </div>
          {matches.length ? (
            <div className={styles.list}>
              {matches.map(item => <Promotion key={item.id} item={item} />)}
            </div>
          ) : <p>선택한 조건에 맞는 행사가 없습니다. 항공사나 혜택 유형을 바꿔 보세요.</p>}
        </>
      )}
      <nav aria-label="항공사 공식 사이트" className={styles.sources}>
        <strong>공식 사이트</strong>
        {airlineIds.map(id => (
          <a href={airlines[id].url} key={id} target="_blank" rel="noopener noreferrer">
            {airlines[id].name} <ExternalLink size={13} aria-hidden />
          </a>
        ))}
      </nav>
    </section>
  );
}
