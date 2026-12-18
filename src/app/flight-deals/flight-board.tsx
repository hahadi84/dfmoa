"use client";

import { ChevronRight, PlaneTakeoff } from "lucide-react";
import Link from "@/components/app-link";
import { useFareClock } from "@/components/use-fare-clock";
import { flightCategories } from "@/lib/flight-categories";
import styles from "./board.module.css";

const expirations = flightCategories.flatMap(group => group.routes.map(route => Date.parse(route.until)));

export function FlightBoard() {
  const now = useFareClock(expirations);
  return (
    <>
      {flightCategories.map(group => (
        <section className={styles.board} key={group.path}>
          <header>
            <h2><PlaneTakeoff size={20} aria-hidden />{group.origin} 출발 · {group.country}</h2>
            <Link href={group.path}>탑승 조건과 면세 쇼핑<ChevronRight size={16} aria-hidden /></Link>
          </header>
          {group.routes.map(route => {
            const published = now !== null && route.isPublished(now);
            return (
              <Link key={route.code} className={styles.row} href={`${group.path}?route=${route.code}#flight-cost`}>
                <span className={styles.place}><strong>{route.city}</strong> {route.airport} <b>{route.code}</b></span>
                <span className={styles.info}>{published ? route.detail : "항공사 운임을 직접 입력해 비교하세요."}</span>
                <span className={styles.fare}>
                  {published ? <>
                    <span>{route.carrier} · {route.label}</span>
                    <strong>{route.amount.toLocaleString("ko-KR")}원{route.kind === "outbound" && "부터"}</strong>
                    <small>{route.checked.replaceAll("-", ". ")} 확인</small>
                  </> : <span>{now === null ? "운임 직접 비교" : "현재 특가 미확인"}</span>}
                </span>
                <span className={styles.compare}>수하물 포함 비교<ChevronRight size={17} aria-hidden /></span>
              </Link>
            );
          })}
        </section>
      ))}
      <p className={styles.basis}>성인 1명 기준 항공사 안내 운임이며 위탁수하물은 별도입니다. 남은 좌석과 결제 금액은 예약 전에 항공사에서 확인하세요.</p>
    </>
  );
}
