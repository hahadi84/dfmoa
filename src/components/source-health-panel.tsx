import { getStoreById, type StoreId } from "@/lib/site-data";
import type { SourceHealth, SourceHealthErrorReason } from "@/lib/search-types";

const sourceReason: Record<SourceHealthErrorReason, string> = {
  rate_limited: "조회 횟수 제한",
  network_error: "면세점 연결 실패",
  parse_error: "표시 가격을 읽을 수 없음",
  function_timeout: "응답 시간 초과",
  cors_or_403: "공식몰 접근 제한",
  cookie_or_login_required: "접속 조건 또는 로그인 확인 필요",
  robots_or_terms_restricted: "자동 수집 제한",
  product_match_failed: "일치하는 상품 미확인",
  low_confidence_match: "상품 규격 확인 필요",
  frontend_state_error: "조회 화면 오류",
  unknown_error: "조회 실패",
};

function getHealthLabel(status: SourceHealth["status"]) {
  switch (status) {
    case "ok":
      return "정상";
    case "degraded":
      return "부분 확인";
    case "blocked":
      return "제한";
    case "error":
      return "오류";
    default:
      return "대기";
  }
}

function getHealthTone(status: SourceHealth["status"]) {
  switch (status) {
    case "ok":
      return "is-available";
    case "degraded":
      return "is-limited";
    case "blocked":
      return "is-soft";
    case "error":
      return "is-soldout";
    default:
      return "is-soft";
  }
}

export function SourceHealthPanel({ sourceHealth }: { sourceHealth: SourceHealth[] }) {
  if (!sourceHealth.length) {
    return null;
  }

  return (
    <article className="surface-card source-health-panel">
      <h2 className="card-title">데이터 기준 시각</h2>
      <div className="source-health-grid">
        {sourceHealth.map((health) => {
          const store = getStoreById(health.sourceId as StoreId);

          return (
            <div key={health.sourceId} className="source-health-item">
              <strong>{store?.shortName ?? health.sourceId}</strong>
              <span className={`status-chip ${getHealthTone(health.status)}`}>{getHealthLabel(health.status)}</span>
              <small>{health.lastSuccessAt ? `성공 ${health.lastSuccessAt}` : health.lastAttemptedAt ? `시도 ${health.lastAttemptedAt}` : "상품 조회 기록 없음"}</small>
              <small>{health.errorReason ? sourceReason[health.errorReason] : health.note}</small>
            </div>
          );
        })}
      </div>
    </article>
  );
}
