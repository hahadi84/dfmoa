import { createHash } from "node:crypto";
import { isNotice } from "../src/lib/airline-event-feed.mjs";

const date = (y, m, d) => ["20" + y.slice(-2), m.padStart(2, "0"), d.padStart(2, "0")].join("-");
function compact(markdown) {
  return markdown.normalize("NFKC")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "").replace(/\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/[\s\u200b*#_|,]/gu, "").replace(/\([월화수목금토일]\)/g, "")
    .replace(/[–—−]/g, "~")
    .replace(/((?:20)?\d\d)[년.-](\d{1,2})[월.-](\d{1,2})일?(?:오전10시|10:00)?[~-](?:((?:20)?\d\d)[년.-])?(\d{1,2})[월.-](\d{1,2})일?/g,
      (_, y, m, d, y2, m2, d2) => date(y, m, d) + "~" + date(y2 || y, m2, d2));
}
const ranges = s => [...s.matchAll(/(20\d\d-\d\d-\d\d)~(20\d\d-\d\d-\d\d)/g)].map(m => [m[1], m[2]]);
const has = (s, ...tokens) => tokens.every(token => s.includes(token));

// Reviewed summaries have stricter checks than title or date equality. A changed
// benefit is left for review, never silently confirmed against a different tier.
const checks = {
  "jeju-bag-dec26": s => has(s, "20%할인", "사전수하물추가5KG", "사이판", "방콕", "다낭", "타이베이") &&
    /사전수하물추가5KG.{0,200}적용노선국내선/.test(s) &&
    !/사전수하물추가5KG.{0,200}적용노선국내선[^※]{0,150}(?:일본|도쿄|오사카)/.test(s),
  "jeju-kakao-dec26": s => has(s, "카카오페이머니결제시", "한국출발", "원화", "1인1회",
    "3000원20만원이상", "6000원40만원이상", "10000원60만원이상"),
  "jeju-transfer-winter": s => has(s, "0.3%", "한국출발전노선", "퀵계좌이체", "1000원이상", "10원", "원화"),
  "trinity-early-dec26": s => has(s, "할인코드DEC26", "인천출발", "오사카(간사이)비즈니스8%", "도쿄(나리타)비즈니스8%"),
  "trinity-dutyfree-dec26": s => has(s, "국제선면세혜택", "신라", "LDF", "등급업그레이드", "예약완료", "배너", "취소/변경"),
  "trinity-kakao-dec26": s => has(s, "카카오페이", "국제선8000원15만원이상", "당일", "복원불가", "공동운항"),
  "korean-grand-sale-2027": s => has(s, "나리타(NRT)", "오사카(KIX)", "일반석", "쿠폰") &&
    /일본.{1,220}\)5%예외기간2027-02-04~2027-02-07/.test(s) &&
    /동남아.{1,240}\)10%예외기간2027-02-05~2027-02-07/.test(s),
  "peach-nagoya-winter": s => has(s, "김포", "나고야", "MM764", "MM767", "다음날",
    "2026-12-29~2026-12-31", "화・수・목", "위탁수하물"),
};

function confirm(item, s) {
  if (!s.includes(item.period.join("~")) || (item.travel && !s.includes(item.travel.join("~")))) return false;
  if (checks[item.id]) return checks[item.id](s);
  if (item.airline !== "korean") return false;
  const city = item.title.match(/인천 출발 ([가-힣]+)행/)?.[1];
  const rate = item.title.match(/\d+%/)?.[0];
  if (!city || !rate || !has(s, "인천출발" + city + "행", "운임의" + rate + "할인",
    "일반석", "스탠다드", "쿠폰발급", "공동운항편제외", "마일리지", "다구간")) return false;
  if (item.target.includes("세이버") && !s.includes("세이버")) return false;
  if (item.id === "korean-komatsu-dec26" && !s.includes("H/E/K/L/U/Q")) return false;
  if (item.id === "korean-vienna-dec26" && !has(s, "2027-03-26~2027-04-04", "2027-04-30~2027-05-02", "2027-03-17~2027-03-26")) return false;
  return true;
}

function korean(s) {
  const route = s.match(/노선인천출발([가-힣·]{2,24})행편도\/왕복/);
  if (!route || !has(s, "구매일", "출발일", "쿠폰발급", "일반석", "홈페이지회원", "마일리지", "다구간", "공동운항편제외")) return;
  const [period, travel] = ranges(s.slice(s.indexOf("구매일"), s.indexOf("구매일") + 110));
  if (!period || !travel || !s.includes("출발일" + travel.join("~"))) return;
  return {
    type: "항공 운임", period, travel,
    title: "인천 출발 " + route[1] + "행 일반석 운임 할인 쿠폰",
    target: "대한항공 홈페이지 회원 · 대상 노선 편도·왕복",
    conditions: "결제 단계에서 쿠폰을 발급받으세요. 목적지와 예약 등급별 할인율, 제외일을 확인하세요. 마일리지 항공권과 다구간 여정, 공동운항편은 제외됩니다.",
  };
}

function jeju(s) {
  const body = s.slice(Math.max(0, s.lastIndexOf("이벤트상세")));
  const match = body.match(/(?:프로모션기간|이벤트상세기간|행사기간)[:·]?(20\d\d-\d\d-\d\d~20\d\d-\d\d-\d\d).{0,20}?탑승기간[:·]?(20\d\d-\d\d-\d\d~20\d\d-\d\d-\d\d)/);
  if (!match) return;
  const dates = { period: match[1].split("~"), travel: match[2].split("~") };
  if (has(body, "우리카드유니온페이", "개인신용", "체크카드", "캐시백", "최초결제건", "탑승완료", "법인", "우리WON페이")) {
    return { ...dates, type: "결제 할인", title: "우리카드 유니온페이 항공권 캐시백",
      target: "개인 신용·체크카드 첫 결제 1회 · 기한 내 탑승 완료 필요",
      conditions: "제주항공 홈페이지나 앱에서 결제하세요. 카드 종류별 환급 한도와 지급일을 확인하세요. 법인·선불·기프트카드 및 우리WON페이 외 간편결제는 제외됩니다." };
  }
  // Do not present combined card, wallet and sign-up benefits as a guaranteed discount.
  const provider = body.slice(match.index, match.index + 180).match(/(토스페이(?!먼츠)|카카오페이|네이버페이|삼성페이|페이코)(?:머니|결제|로|등록|즉시)/)?.[1];
  if (!provider || !has(body, "즉시할인", "이상결제", "제주항공공식", "선착순")) return;
  return { ...dates, type: "결제 할인", title: provider + " 항공권 결제 즉시 할인",
    target: "제주항공 공식 채널에서 " + provider + "로 결제하는 고객 · 선착순",
    conditions: "결제 전 최소 금액과 대상 결제 수단을 확인하세요. 신규 가입 적립이나 카드 혜택은 중복 적용 여부를 별도로 확인하세요." };
}

function trinity(s) {
  if (has(s, "수험생본인및동반1인", "증빙서류원본", "한국출발", "제외기간", "할인코드중복적용불가")) {
    const [period, travel] = ranges(s.slice(s.indexOf("적용기간"), s.indexOf("적용기간") + 85));
    const year = s.match(/(20\d\d)학년도대학수학능력시험/)?.[1];
    if (!year || !period || !travel || !s.includes("탑승기간" + travel.join("~"))) return;
    return { type: "항공 운임", period, travel, title: year + "학년도 수능 수험생과 동반 1인 운임 할인",
      target: "공항에서 증빙 서류 원본 확인 · 국제선은 한국 출발에 한정",
      conditions: "노선과 운임 등급별 할인율 및 제외일이 다릅니다. 예약 전 프로모션 할인 코드를 삭제하고 탑승 당일 필요한 원본 서류를 확인하세요." };
  }
  const local = s.match(/사용기간(20\d\d-\d\d-\d\d~20\d\d-\d\d-\d\d)탑승기간(20\d\d-\d\d-\d\d~20\d\d-\d\d-\d\d).{0,25}국내선(\d+)만원이상결제시(\d+)원([가-힣·]+)출발국제선(\d+)만원이상결제시(\d+)원([가-힣·]+)출발쿠폰/);
  if (!local || !has(s, "우리동네할인", "홈페이지", "선착순")) return;
  return { type: "항공 운임", period: local[1].split("~"), travel: local[2].split("~"),
    title: "지역 공항 출발 국내선·국제선 할인 쿠폰",
    target: "국내선은 " + local[5] + " 출발, 국제선은 " + local[8] + " 출발",
    conditions: "국내선 " + local[3] + "만 원 이상, 국제선 " + local[6] + "만 원 이상 결제 시 적용됩니다. 선착순 발급으로 제외 기간과 항공편을 확인하세요." };
}

function peach(s) {
  const route = s.match(/(인천|김포|부산|제주)[ー→-]([가-힣]{2,10})왕복/);
  const sale = [...s.matchAll(/판매기간(20\d\d-\d\d-\d\d~20\d\d-\d\d-\d\d)23:59\(KST\)/g)];
  const trip = s.match(/탑승기간(20\d\d-\d\d-\d\d~20\d\d-\d\d-\d\d)/);
  if (route && sale.length === 1 && trip && has(s, "특별운임", "대상항공편", "위탁수하물")) {
    return { type: "항공 운임", period: sale[0][1].split("~"), travel: trip[1].split("~"),
      title: route[1] + " 출발 " + route[2] + " 왕복 특별 운임",
      target: "지정 항공편 왕복 예약 · 적용 요일과 체류 일정 확인",
      conditions: "탑승 가능일과 제외일, 귀국편 제한 및 위탁수하물 요금을 예약 전 확인하세요." };
  }
}

const parse = { korean, jeju, trinity, peach };

export function inspectNotice(airline, url, page, existing, day) {
  if (!isNotice(airline, url) || (existing && existing.url !== url)) throw Error("notice mismatch");
  const s = compact(page.text);
  if (/(?:본|해당)이벤트는종료되었습니다|이미종료된이벤트입니다|프로모션이종료되었습니다/.test(s)) {
    return existing ? { closed: existing.id } : null;
  }
  if (existing && !existing.id.startsWith("auto-")) {
    return confirm(existing, s) ? { unchanged: existing.id } : null;
  }
  const offer = parse[airline](s);
  if (!offer || offer.period[0] > day || offer.period[1] < day || offer.travel[1] < day) return null;
  // Avoid displaying a timed launch before its opening and an intraday expiry after its cutoff.
  if ((day === offer.period[0] && /오전|오후|\d{1,2}:\d\d/.test(s)) ||
      (day === offer.period[1] && /\d{4}-\d\d-\d\d(?!23:59)\d{1,2}:\d\d/.test(s))) return null;
  const id = existing?.id || "auto-" + airline + "-" + createHash("sha256").update(url).digest("hex").slice(0, 14);
  return { entry: { id, airline, ...offer, url } };
}
