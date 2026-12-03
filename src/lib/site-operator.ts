import { SITE_SERVICE_URL } from "./site-service-url.mjs";

export const SITE_OPERATOR = {
  name: "DFMOA 운영자",
  email: "dfmoa.contact@gmail.com",
  siteName: "면세모아 DFMOA",
  serviceUrl: SITE_SERVICE_URL,
  legacyUrls: ["https://dfmoa.netlify.app"],
  operationType: "개인 · 비영리",
  incomeStatus: "현재 영업 수익 발생 전 (쿠팡 파트너스 제휴 링크 포함)",
  hostingProvider: "Netlify, Inc. (미국)",
  analyticsProvider: "Google LLC (미국)",
  analyticsTagId: "G-SRSWS2FHS2",
  analyticsMeasurementId: "G-VXFLYV6T34",
  affiliatePartner: "Coupang Corp.",
  privacyOfficer: {
    name: "DFMOA 운영자",
    email: "dfmoa.contact@gmail.com",
    role: "개인정보 보호책임자",
  },
  krPrivacyAuthority: {
    name: "개인정보보호위원회",
    phone: "1833-6972 (국번 없이)",
    url: "https://www.privacy.go.kr",
  },
  krDisputeMediation: [
    { name: "개인정보 분쟁조정위원회", phone: "1833-6972", url: "https://www.kopico.go.kr" },
    { name: "대검찰청 사이버수사과", phone: "1301", url: "https://spo.go.kr" },
    { name: "경찰청 사이버수사국", phone: "182", url: "https://ecrm.police.go.kr" },
  ],
} as const;
