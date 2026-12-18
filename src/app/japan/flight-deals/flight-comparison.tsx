"use client";

import { ArrowUpRight, Calculator, Plane, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { useFareClock } from "@/components/use-fare-clock";
import {
  applyFare, compareTickets, destinations, emptyTicket, hasPublishedFare, parseWon, routes, totals, won,
  type Bags, type Destination, type Ticket,
} from "@/lib/japan-flights";
import styles from "./flights.module.css";

const choices: [Bags, string][] = [["none", "부치지 않음"], ["return", "귀국편만"], ["out", "출국편만"], ["both", "왕복 모두"]];
const letters = ["A", "B"] as const;
type Letter = typeof letters[number];
const blank = () => ({ A: emptyTicket(), B: emptyTicket(), bags: "return" as Bags, preset: false });

const expirations = destinations.map(code => Date.parse(routes[code].until));
const initialForms = () => Object.fromEntries(destinations.map(code => [code, blank()])) as Record<Destination, ReturnType<typeof blank>>;

function MoneyField({ name, label, value, fee = false, update }: {
  name: Letter; label: string; value: string; fee?: boolean; update: (v: string) => void;
}) {
  const amount = parseWon(value, fee);
  const invalid = value !== "" && amount === null;
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <span className={styles.money}>
        <input inputMode="numeric" type="text" autoComplete="off" aria-label={`항공권 ${name} ${label} 원`}
          value={value} placeholder={fee ? "포함 시 0" : "금액 입력"} aria-invalid={invalid}
          onFocus={e => { if (amount !== null) e.currentTarget.select(); }}
          onChange={e => update(e.target.value)}
          onBlur={() => {
            if (amount !== null && value !== amount.toLocaleString("ko-KR")) update(amount.toLocaleString("ko-KR"));
          }} />
        <span aria-hidden>원</span>
      </span>
      {invalid && <small>8자리 이내의 {fee ? "0원 이상" : "1원 이상"} 정수로 입력하세요.</small>}
    </label>
  );
}

function TicketFields({ name, ticket, bags, update }: {
  name: Letter; ticket: Ticket; bags: Bags; update: (change: Partial<Ticket>) => void;
}) {
  const cost = totals(ticket, bags);
  const field = (key: Exclude<keyof Ticket, "mode">, label: string, fee = false) =>
    <MoneyField key={key} name={name} label={label} fee={fee} value={ticket[key]} update={value => update({ [key]: value })} />;
  return (
    <section className={styles.ticket} aria-label={`항공권 ${name}`}>
      <div className={styles.ticketHead}>
        <h3>항공권 {name}</h3>
        <select aria-label={`항공권 ${name} 운임 입력 방식`} value={ticket.mode}
          onChange={e => update({ mode: e.target.value === "split" ? "split" : "round" })}>
          <option value="round">왕복 총액</option>
          <option value="split">편도별 입력</option>
        </select>
      </div>
      <div className={styles.fields}>
        {ticket.mode === "round" ? field("round", "왕복 항공료") : <>{field("out", "출국 항공료")}{field("back", "귀국 항공료")}</>}
      </div>
      {bags !== "none" && <div className={styles.fields}>
        {(bags === "out" || bags === "both") && field("outFee", "출국편 수하물", true)}
        {(bags === "return" || bags === "both") && field("backFee", "귀국편 수하물", true)}
      </div>}
      <div className={styles.total}><span>{name} 총액</span><strong>{cost.total === null ? "입력 대기" : won(cost.total)}</strong></div>
    </section>
  );
}

export function FlightComparison() {
  const now = useFareClock(expirations);
  const [code, setCode] = useState<Destination>(destinations[0]);
  const [forms, setForms] = useState(initialForms);
  const heading = useRef<HTMLHeadingElement>(null);
  const sent = useRef(new Set<Destination>());
  const current = forms[code];
  const active = now !== null && hasPublishedFare(code, now);
  // Keep manually typed amounts independent of the expiring promotional amount.
  const A = current.preset && active ? applyFare(current.A, code) : current.A;
  const { B, bags } = current;
  const a = totals(A, bags);
  const b = totals(B, bags);
  const complete = a.total !== null && b.total !== null;

  // Only take the airport code from the category link. Amounts always come
  // from the verified local route and are checked again after hydration.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("route");
    const dest = destinations.find(item => item === requested);
    if (!dest) return;
    const frame = requestAnimationFrame(() => {
      setCode(dest);
      if (hasPublishedFare(dest, Date.now())) {
        setForms(prev => ({ ...prev, [dest]: { ...prev[dest], preset: true } }));
      }
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!complete || sent.current.has(code)) return;
    const timer = window.setTimeout(() => {
      sent.current.add(code);
      trackEvent("flight_compare_complete", { destination: code, baggage: bags });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [complete, code, bags]);

  function loadOffer(dest: Destination) {
    if (!hasPublishedFare(dest, Date.now())) return;
    setCode(dest);
    setForms(prev => {
      const ticket = prev[dest].A;
      const A: Ticket = routes[dest].kind === "round"
        ? { ...ticket, mode: "round", round: "" }
        : { ...ticket, mode: "split", out: "" };
      return { ...prev, [dest]: { ...prev[dest], A, preset: true } };
    });
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "start" });
  }

  function edit(name: Letter, change: Partial<Ticket>) {
    const key = routes[code].kind === "round" ? "round" : "out";
    setForms(prev => {
      const form = prev[code];
      const override = name === "A" && ("mode" in change || key in change);
      return { ...prev, [code]: {
        ...form, preset: !override && form.preset, [name]: { ...form[name], ...change },
      } };
    });
  }

  return (
    <>
      <div className={styles.cards}>
        {destinations.map(dest => {
          const route = routes[dest];
          const published = now !== null && hasPublishedFare(dest, now);
          const link = published ? route.source : route.fallback;
          return (
            <article className={styles.route} key={dest}>
              <header><span>인천 ICN</span><Plane size={18} aria-hidden /><h2>{route.city} {route.airport} <span>{dest}</span></h2></header>
              {published ? <>
                <div className={styles.price}>
                  <span>{route.carrier} · {route.label}</span>
                  <strong>{won(route.amount)}{route.kind === "outbound" ? "부터" : ""}</strong>
                </div>
                <p>{route.detail}</p>
                <details>
                  <summary>탑승 조건과 일정</summary>
                  <ul>{route.terms.map(term => <li key={term}>{term}</li>)}</ul>
                </details>
                <small>공식 안내 확인 {route.checked.replaceAll("-", ". ")} · 위탁수하물 별도</small>
              </> : <p className={styles.empty}>
                {now === null ? "항공사 공식 페이지에서 노선별 운임과 조건을 확인하세요." : "표시할 특가가 없습니다. 날짜별 운임을 확인해 직접 비교하세요."}
              </p>}
              <div className={styles.actions}>
                {published && <button className="button" type="button" onClick={() => loadOffer(dest)}
                  aria-label={route.city + " 운임을 항공권 A에 넣기"}>{route.kind === "round" ? "왕복가" : "편도가"} A에 넣기</button>}
                <a href={link} target="_blank" rel="noopener noreferrer" onClick={() =>
                  trackEvent("flight_airline_open", { destination: dest, carrier: link.includes("zipair") ? "zipair" : "peach" })}>
                  {link.includes("zipair") ? "ZIPAIR" : "피치항공"}에서 확인 <ArrowUpRight size={16} aria-hidden />
                </a>
              </div>
            </article>
          );
        })}
      </div>
      <p className={styles.note}>성인 1명 기준의 공식 안내 금액입니다. 남은 좌석과 최종 결제액은 항공사에서 확인하세요.</p>
      <noscript><p>자동 계산과 기간별 특가 표시에는 자바스크립트가 필요합니다. 위 항공사 링크에서 운임을 확인할 수 있습니다.</p></noscript>
      <section className={styles.calculator} aria-labelledby="flight-cost">
        <div className={styles.titleRow}>
          <h2 id="flight-cost" tabIndex={-1} ref={heading}><Calculator size={21} aria-hidden />수하물 포함 비용 계산기</h2>
          <button className={styles.reset} type="button" onClick={() => setForms(prev => ({ ...prev, [code]: blank() }))}>
            <RotateCcw size={15} aria-hidden /> 초기화
          </button>
        </div>
        <div className={styles.options}>
          <div role="group" aria-label="도착 공항"><span>도착 공항</span>
            {destinations.map(dest => <button type="button" key={dest} aria-pressed={code === dest}
              onClick={() => setCode(dest)}>{routes[dest].city} {dest}</button>)}
          </div>
          <div role="group" aria-label="위탁수하물"><span>위탁수하물</span>
            {choices.map(([id, label]) => <button type="button" key={id} aria-pressed={bags === id}
              onClick={() => setForms(prev => ({ ...prev, [code]: { ...prev[code], bags: id } }))}>{label}</button>)}
          </div>
        </div>
        <p>같은 일정의 세금·유류할증료 포함 항공료를 입력하세요. {bags !== "none" && "수하물이 이미 포함된 구간은 0원을 입력하세요."}</p>
        <div className={styles.tickets}>
          {letters.map(name => <TicketFields key={name} name={name} ticket={name === "A" ? A : B} bags={bags}
            update={change => edit(name, change)} />)}
        </div>
        <p className={styles.result} role="status" data-complete={complete}>{compareTickets(a, b)}</p>
      </section>
    </>
  );
}
