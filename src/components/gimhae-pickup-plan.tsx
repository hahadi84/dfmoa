"use client";

import { useState } from "react";
import { Clock3, TriangleAlert } from "lucide-react";
import { gimhaeTimes } from "@/lib/gimhae-time.mjs";
import styles from "./gimhae-pickup-plan.module.css";

const copy = {
  ko: {
    title: "인도장에 몇 시까지 가면 될까요?",
    label: "출발 예정 시각 (한국 시간)", example: "예시", previous: "전날 ",
    stores: ["신라면세점", "롯데면세점"], by: "까지", when: ["출발 1~2시간 전", "출발 1시간 전까지"],
    empty: "항공권에 적힌 출발 시각을 선택하세요.",
    help: "인도장 방문을 계획할 때 참고하세요. 주문 마감과 탑승 시각은 별도로 확인하고, 당일에는 교환권과 현장 안내를 우선하세요.",
    warning: "롯데 방문 기준 시각이 통상 운영시간(06:00~22:00)의 경계이거나 범위 밖입니다. 출국 전에 각 인도장에 수령 가능 여부를 문의하세요.",
    early: "이른 아침에는 출국심사 시작 시각과 인도장 운영 여부를 미리 확인하세요.",
  },
  ja: {
    title: "引渡場には何時に着けばいい？",
    label: "出発予定時刻（韓国時間）", example: "入力例", previous: "前日 ",
    stores: ["新羅免税店", "ロッテ免税店"], by: "まで", when: ["出発の1〜2時間前", "出発の1時間前まで"],
    empty: "航空券に記載の出発予定時刻を選んでください。",
    help: "引渡場に着く時刻の目安です。注文締め切りと搭乗時刻は別途確認し、当日は引換券と現地の案内を優先してください。",
    warning: "ロッテの引渡場に着く目安が通常の営業時間（6:00〜22:00）の開始・終了時刻、または時間外にあたります。事前に各引渡場に受け取りの可否をご確認ください。",
    early: "早朝便の場合は、出国審査の開始時刻と各引渡場の営業状況を事前にご確認ください。",
  },
};

export function GimhaePickupPlan({ locale }: { locale: keyof typeof copy }) {
  const t = copy[locale];
  const [value, setValue] = useState("10:00");
  const times = gimhaeTimes(value);
  const show = (time: { previous: boolean; clock: string }) => (time.previous ? t.previous : "") + time.clock;
  const note = times?.checkLotte ? t.warning : times?.early ? t.early : "";
  return <section id="gimhae-plan" className={styles.planner} aria-labelledby="plan-title" lang={locale}>
    <h2 id="plan-title"><Clock3 aria-hidden size={20}/>{t.title}</h2>
    <div className={styles.grid} data-nosnippet="">
      <div className={styles.input}>
        <label htmlFor="departure">{t.label}</label>
        <input type="time" id="departure" autoComplete="off" value={value}
          onChange={e => setValue(e.currentTarget.value)} aria-describedby="plan-help" />
        <div className={styles.examples}>
          <span>{t.example}</span>
          {["07:00", "10:00"].map(example => <button key={example} type="button"
            onClick={() => setValue(example)}>{example}</button>)}
        </div>
      </div>
      <div className={styles.results} role="status" aria-atomic="true">
        {times ? <>
          <div><span>{t.stores[0]}<small>{t.when[0]}</small></span>
            <strong>{show(times.start)}{locale === "ko" ? " ~ " : "〜"}{show(times.end)}</strong></div>
          <div><span>{t.stores[1]}<small>{t.when[1]}</small></span>
            <strong>{show(times.end)}{t.by}</strong></div>
          {note && <p className={styles.warning}><TriangleAlert size={17} aria-hidden/>{note}</p>}
        </> : <p>{t.empty}</p>}
      </div>
    </div>
    <p className={styles.help} id="plan-help">{t.help}</p>
  </section>;
}
