import type { Metadata } from "next";
import Link from "@/components/app-link";
import { SITE_OPERATOR } from "@/lib/site-operator";

export const metadata: Metadata = {
  title: "개인정보처리방침",
  description: "DFMOA 개인정보 처리 항목, 이용 목적, 보유 기간, 쿠키, 권리 행사 방법 안내",
  alternates: {
    canonical: "/privacy",
  },
};

const effectiveDate = "2026-04-20";
const updatedDate = "2027-01-01 (관심상품 목표가의 브라우저 저장 안내)";

const collectionRows = [
  ["기존 신청", "이메일 주소", "기존 리포트·가격 알림 신청자의 수신거부 처리 (신규 접수 종료)"],
  ["자동수집", "IP 주소, 쿠키, User-Agent, 브라우저 종류, 방문일시, 방문 페이지, 유입 경로, 클릭 행동", "사이트 이용 전 과정"],
  ["검색 집계", "등록 상품 식별자, 한국 날짜, 상품·날짜·임시 탭 식별자의 해시", "상품 검색 화면 (Do Not Track 요청 제외)"],
  ["없음", "주민등록번호, 카드정보, 계좌정보 등", "수집 안 함"],
];

const processorRows = [
  [SITE_OPERATOR.hostingProvider.replace(" (미국)", ""), "웹사이트 호스팅·정적 자산 전달", "미국"],
  [
    SITE_OPERATOR.analyticsProvider.replace(" (미국)", ""),
    `방문 및 광고 실적 분석(Google Analytics 4, 측정 ID ${SITE_OPERATOR.analyticsMeasurementId})`,
    "미국",
  ],
  [SITE_OPERATOR.analyticsProvider.replace(" (미국)", ""), "Google AdSense 광고 제공", "미국"],
];

const cookieRows = [
  ["dfmoa:favorites (브라우저 저장소)", "관심상품과 목표가를 이 브라우저에서 비교합니다. 목표가는 브라우저에만 저장하며 서버로 전송하지 않습니다.", "관심 해제 또는 사이트 데이터 삭제 시까지", "관심상품에서 목표가 삭제 또는 관심 해제"],
  [
    "_ga, _ga_*",
    `Google Analytics 4 방문 분석 (측정 ID ${SITE_OPERATOR.analyticsMeasurementId})`,
    "최장 2년",
    "브라우저 설정 또는 Google Analytics 차단 부가기능",
  ],
  ["dfmoa:home-ad-height:v1 (브라우저 저장소)", "PC 홈 광고 높이 실험 그룹 유지 · 90 또는 250만 저장", "사이트 데이터 삭제 시까지", "브라우저에서 사이트 데이터 삭제 또는 저장 차단"],
  ["dfmoa:search-detail (탭 저장소)", "검색 결과에서 상품 상세로 이동했는지 확인합니다. 상품 ID, 선택 위치, 검색 일치 유형, 가격 표시 여부와 이동 시각을 사용하며 검색어는 저장하지 않습니다.", "상세 페이지에서 읽은 즉시 삭제합니다. 이동이 완료되지 않으면 탭 종료까지 남을 수 있으며 90초가 지나면 집계하지 않습니다.", "브라우저 저장 차단 또는 추적 금지 설정"],
  ["AdSense 관련", "광고 제공 및 맞춤형 광고", "Google 정책에 따름", "Google 광고 설정"],
];

function PolicyTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="policy-table-wrap">
      <table className="policy-table">
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.join("-")}>
              {row.map((cell) => (
                <td key={cell}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PrivacyPage() {
  return (
    <section className="page-section is-tight">
      <div className="container">
        <div className="breadcrumb">
          <Link href="/">홈</Link>
          <span>/</span>
          <span>개인정보처리방침</span>
        </div>

        <article className="surface-card policy-article">
          <span className="eyebrow">Privacy</span>
          <h1 className="page-title">개인정보처리방침</h1>
          <p className="page-description">
            {SITE_OPERATOR.siteName}는 개인정보보호법 제30조에 따라 개인정보 처리 기준과 이용자 권리 행사 방법을
            안내합니다.
          </p>

          <div className="policy-highlight">
            <strong>DFMOA는 개인이 운영하는 정보 제공 서비스이며, Google AdSense 광고를 통해 수익이 발생할 수 있습니다.</strong>{" "}
            수익 구조 또는 운영 주체가 변경되는 경우 본 방침을 갱신해 공지합니다.
          </div>

          <p className="section-copy">
            시행일: {effectiveDate}
            <br />
            최종 수정일: {updatedDate}
          </p>

          <section>
            <h2>1. 총칙</h2>
            <p>
              본 방침은 {SITE_OPERATOR.serviceUrl}에서 제공하는 면세 가격 비교, 주간 리포트, 문의 접수
              기능에 적용됩니다. DFMOA는 {SITE_OPERATOR.operationType} 운영 서비스이며, 운영자 정보는 아래 방침과
              푸터에 표시된 내용을 기준으로 합니다.
            </p>
          </section>

          <section>
            <h2>2. 수집하는 개인정보 항목 및 수집 방법</h2>
            <PolicyTable headers={["구분", "항목", "수집 시점"]} rows={collectionRows} />
            <p>
              DFMOA는 결제 기능을 제공하지 않으며 주민등록번호, 카드정보, 계좌정보를 수집하지 않습니다. 문의 양식에
              사용자가 직접 입력한 이름 또는 닉네임, 회신 이메일, 문의 내용은 문의 처리 목적으로만 확인합니다.
            </p>
          </section>

          <section>
            <h2>3. 개인정보의 수집·이용 목적</h2>
            <ul>
              <li>메일링: 기존 신청자의 수신거부 처리</li>
              <li>자동수집 정보: 서비스 품질 개선, 방문 분석, 보안 및 광고 제공</li>
              <li>광고 실적 분석: Google Analytics 4와 Google AdSense를 연결해 페이지별 방문과 광고 노출, 광고 수입을 함께 분석합니다.</li>
              <li>검색 집계: 최근 7일 인기상품 순위와 가격 수집 우선순위 결정. 검색 원문, IP 주소와 임시 탭 식별자는 이 집계에 저장하지 않습니다.</li>
              <li>문의 정보: 데이터 오류 확인, 권리자 요청 처리, 서비스 개선 의견 회신</li>
            </ul>
          </section>

          <section>
            <h2>4. 개인정보의 보유 및 이용 기간</h2>
            <ul>
              <li>이메일: 구독 해지 즉시 파기. 단, 수신거부 중복 방지용 해시값은 해지 후 30일 보관</li>
              <li>접속 로그: 3개월 보관 후 자동 삭제(통신비밀보호법 제15조의2)</li>
              <li>분석용 쿠키(GA4): Google 정책에 따라 최장 14개월</li>
              <li>검색 집계: 최근 7일을 집계하며 범위 밖 기록은 매일 정리합니다. 브라우저 탭 식별자는 sessionStorage에 보관하며 탭 세션 종료 시 삭제됩니다.</li>
              <li>문의 내용: 처리 완료 후 1년 이내 파기. 권리 분쟁 대응이 필요한 경우 필요한 범위에서 보관</li>
            </ul>
          </section>

          <section>
            <h2>5. 개인정보의 파기 절차 및 방법</h2>
            <p>
              보유 기간이 끝나거나 처리 목적이 달성된 개인정보는 지체 없이 파기합니다. 전자적 파일은 복구 불가 방법으로
              영구 삭제하며, Netlify 배포 환경 특성상 반영 가능한 범위에서 즉시 삭제 상태를 반영합니다. 출력물은
              운영하지 않으므로 별도 파기 대상이 없습니다.
            </p>
          </section>

          <section>
            <h2>6. 개인정보의 제3자 제공</h2>
            <p>
              DFMOA는 이용자의 개인정보를 원칙적으로 제3자에게 제공하지 않습니다. 다만 법령에 따른 수사, 재판, 행정기관
              요청에 협조해야 하는 경우 필요한 범위에서 제공할 수 있습니다.
            </p>
          </section>

          <section>
            <h2>7. 개인정보 처리 위탁</h2>
            <PolicyTable headers={["수탁자", "위탁 업무", "보관 국가"]} rows={processorRows} />
            <p>
              위탁 업무는 서비스 운영에 필요한 범위로 제한합니다. Google AdSense는 광고 기능이 적용된 페이지에서 사용됩니다.
            </p>
          </section>

          <section>
            <h2>8. 국외 이전</h2>
            <p>
              Netlify와 Google 서비스 이용 과정에서 국외 이전이 발생할 수 있습니다. 이전 국가는 미국, 이전 시점은 접속
              즉시, 이전 방법은 HTTPS로 암호화된 네트워크 전송입니다. 국외 이전을 원하지 않는 경우 서비스 이용을 중단할
              수 있으나, 호스팅과 분석 도구의 특성상 부분 거부는 기술적으로 어렵습니다.
            </p>
          </section>

          <section>
            <h2>9. 이용자 및 법정대리인의 권리와 행사 방법</h2>
            <p>
              이용자는 개인정보 열람, 정정, 삭제, 처리정지를 요구할 수 있습니다. 권리 행사는{" "}
              <a href={`mailto:${SITE_OPERATOR.email}`}>{SITE_OPERATOR.email}</a>로 요청할 수 있으며, DFMOA는 본인 확인과
              요청 범위 확인 후 14일 이내 조치합니다.
            </p>
          </section>

          <section>
            <h2>10. 자동 수집 장치(쿠키)의 설치·운영 및 거부</h2>
            <PolicyTable headers={["쿠키명", "목적", "유효 기간", "거부 방법"]} rows={cookieRows} />
            <p>
              Google을 포함한 제3자 광고 제공업체는 이용자의 이 사이트 및 다른 웹사이트 방문 기록을 바탕으로 쿠키를
              사용해 광고를 게재할 수 있습니다. Google과 파트너는 광고 쿠키를 이용해 방문 기록에 맞춘 광고를 제공할 수 있습니다.
              이용자는 아래 Google 광고 설정에서 맞춤형 광고를 관리하거나 거부할 수 있으며, 다른 광고 제공업체의 쿠키 선택은{" "}
              <a href="https://optout.aboutads.info/" target="_blank" rel="noopener noreferrer">광고 쿠키 거부 도구</a>
              에서 관리할 수 있습니다.
            </p>
            <p>
              Google Analytics 차단 부가기능은{" "}
              <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer">
                tools.google.com/dlpage/gaoptout
              </a>
              에서 확인할 수 있습니다. 맞춤형 광고 설정은{" "}
              <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">
                Google 광고 설정
              </a>
              에서 변경할 수 있습니다.
            </p>
          </section>

          <section>
            <h2>11. 개인정보 보호책임자 및 담당부서</h2>
            <ul>
              <li>이름: {SITE_OPERATOR.privacyOfficer.name}</li>
              <li>역할: {SITE_OPERATOR.privacyOfficer.role}</li>
              <li>
                이메일: <a href={`mailto:${SITE_OPERATOR.privacyOfficer.email}`}>{SITE_OPERATOR.privacyOfficer.email}</a>
              </li>
              <li>현재 개인 비영리 운영 단계로 별도 전화 연락처는 운영하지 않습니다.</li>
            </ul>
          </section>

          <section>
            <h2>12. 개인정보 열람청구 접수·처리 부서</h2>
            <p>
              DFMOA는 별도 담당부서를 두지 않고 개인정보 보호책임자가 직접 열람청구를 접수·처리합니다. 접수 이메일은{" "}
              <a href={`mailto:${SITE_OPERATOR.email}`}>{SITE_OPERATOR.email}</a>이며, 회신은 영업일 기준 14일 이내를
              원칙으로 합니다.
            </p>
          </section>

          <section>
            <h2>13. 권익침해 구제 방법</h2>
            <ul>
              <li>
                {SITE_OPERATOR.krDisputeMediation[0].name}: {SITE_OPERATOR.krDisputeMediation[0].phone} /{" "}
                <a href={SITE_OPERATOR.krDisputeMediation[0].url} target="_blank" rel="noopener noreferrer">
                  kopico.go.kr
                </a>
              </li>
              <li>
                {SITE_OPERATOR.krPrivacyAuthority.name}: {SITE_OPERATOR.krPrivacyAuthority.phone} /{" "}
                <a href={SITE_OPERATOR.krPrivacyAuthority.url} target="_blank" rel="noopener noreferrer">
                  privacy.go.kr
                </a>
              </li>
              {SITE_OPERATOR.krDisputeMediation.slice(1).map((agency) => (
                <li key={agency.name}>
                  {agency.name}: {agency.phone} /{" "}
                  <a href={agency.url} target="_blank" rel="noopener noreferrer">
                    {agency.url.replace("https://", "")}
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2>14. 방침 변경에 관한 사항</h2>
            <p>
              본 방침의 중요한 변경은 시행 최소 7일 전 사이트를 통해 공지합니다. 이용자의 권리·의무에 중대한 영향을 주는
              변경은 시행 최소 30일 전 사전 공지합니다.
            </p>
            <p>
              시행일: {effectiveDate}
              <br />
              최종 수정일: {updatedDate}
            </p>
          </section>
        </article>
      </div>
    </section>
  );
}
