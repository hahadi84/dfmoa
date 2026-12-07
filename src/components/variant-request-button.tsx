"use client";

import { useState } from "react";

let transientId: string | undefined;
function requestBrowserId() {
  const key = "dfmoa-variant-request-device";
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem(key, id);
    return id;
  } catch {
    return transientId ??= crypto.randomUUID();
  }
}

export function VariantRequestButton({ query }: { query: string }) {
  const [state, setState] = useState<"ready" | "sending" | "sent" | "error">("ready");
  async function request() {
    setState("sending");
    try {
      const result = await fetch("/api/variant-request", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, browserId: requestBrowserId() }), signal: AbortSignal.timeout(10000),
      });
      if (result.status !== 204) throw new Error("Request unavailable");
      setState("sent");
    } catch { setState("error"); }
  }
  return <div>
    <button type="button" className="button is-secondary" disabled={state === "sending" || state === "sent"} onClick={request}>
      {state === "sent" ? "수집 요청 접수됨" : state === "sending" ? "접수 중…" : "이 규격 수집 요청"}
    </button>
    <p role="status">{state === "error" ? "요청을 저장하지 못했습니다. 다시 시도해 주세요."
      : state === "sent" ? "요청을 접수했습니다. 여러 사용자가 요청한 규격부터 면세점에서 확인합니다." : ""}</p>
  </div>;
}
