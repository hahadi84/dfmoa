# 항공사 이벤트 자동 수집

## 실행과 공개

- 한국 시간 매일 06시 15분에 [GitHub Actions의 Airline event collection](https://github.com/hahadi84/dfmoa/actions/workflows/airline-events.yml) 실행을 예약했다. GitHub 대기열에 따라 시작이 늦어질 수 있다. PC, Codex 앱, 로컬 로그인 없이 GitHub 서버에서 실행한다.
- 기본 브랜치에서 수동 실행하거나 수집기와 워크플로를 변경할 때에도 같은 검증을 거친다. 수집 결과 커밋은 다시 수집을 실행하지 않는다.
- 수집기는 [Jina Reader](https://jina.ai/reader/)에 항공사의 공개 목록과 상세 공지 URL만 전달한다. 별도 API 키와 예약자 정보는 사용하지 않는다. DFMOA의 robots.txt 확인을 요청하며 요청 시작 간격은 3.65초 이상으로 둔다. 할당량 초과가 감지되면 이후 호출을 중단한다.
- 확인된 변경만 `data/content/airline-events.json`에 모아 `[skip netlify]` 커밋으로 저장한다. 정기 배포는 월요일로 유지한다. 항공권 페이지가 배포된 후에는 `/api/airline-events`가 main의 최신 검증본을 제공한다. CDN 캐시는 최대 5분이다. 화면은 첫 진입, 탭 복귀 및 열린 탭에서 매시간 갱신을 시도한다.
- 한국 시간 07시로 예약된 Daily price snapshot은 별도로 저장본의 형식과 확인일을 검사한다. 두 작업은 시작 시각이 서로 달라질 수 있다. 실제 수집 결과는 Airline event collection의 실행 요약과 커밋에서 확인한다.

## 수집 기준

| 항공사 | 후보를 찾는 곳 | 확인하는 내용 |
| --- | --- | --- |
| [대한항공](https://www.koreanair.com/contents/promotion/list?hc=kr&hl=ko) | 한국어 이벤트 목록의 항공권 행사 | 상세의 출발지, 노선, 구매일과 출발일, 회원·좌석 등급 조건 |
| [제주항공](https://www.jejuair.net/ko/event/event.do) | 진행 프로모션에 연결된 행사 번호 | 적용 기간과 탑승 기간, 결제 수단 또는 수하물 혜택 |
| [트리니티항공](https://www.trinityairways.com/app/promotion/event/being?langCode=ko-KR&regionCode=KR) | 진행 이벤트의 공개 상세 링크 식별자 | 국내외 출발지와 이용 기간, 쿠폰 또는 증빙 조건 |
| [피치항공](https://www.flypeach.com/kr) | 한국어 홈의 특가 링크 | 왕복 여정, 판매 종료일, 탑승일과 제외 조건 |

1. 항공사별로 목록에 없어도 기존 미마감 공지를 오래된 확인일 순으로 최대 16건, 신규 후보를 최대 6건까지 확인한다. 제목과 요약만으로 행사 등록이나 확인일 갱신을 하지 않는다.
2. 직접 정리한 기존 행사는 기간과 해당 혜택의 핵심 조건이 다시 확인된 경우에만 확인일을 갱신한다. 신규 행사는 수집기가 해석할 수 있는 상세 형식만 등록한다. 적용 조건을 추정하거나 할인율과 적립을 합산하지 않는다.
3. 공식 상세 주소가 허용된 항공사와 형식에 맞는지, 기간과 고유 ID가 유효한지, 중복이 없는지 검사한다. 목록에서 사라지거나 일부 본문만 읽힌 경우에는 이전 확인일을 유지한다. 공식 종료 안내 또는 마감일이 확인되면 제외한다. 확인일을 포함해 7일이 지나면 재확인 전까지 노출을 중단한다.
4. 일부만 실패하면 확인된 항목을 반영하고 실행 요약에 미확인 건수를 남긴다. 전체 실패 시 파일을 유지하고 작업을 실패로 표시한다. 저장 시각이 48시간 이상 지나면 정기 가격 점검에도 경고를 남긴다.

## 점검 명령

```sh
node --test scripts/airline-collection.test.mjs scripts/airline-hosted.test.mjs
node scripts/collect-airlines.mjs
node scripts/airline-collection.mjs --audit
```

가운데 명령은 공개 사이트에서 읽고 검증한 결과만 출력한다. 저장하려면 `node scripts/collect-airlines.mjs --apply`를 사용한다. 미지원 행사 유형은 공식 상세에서 실제 조건을 대조한 뒤 `scripts/airline-notices.mjs`에 추출 규칙과 테스트를 추가한다. 사이트 구조가 달라지면 `scripts/airline-sources.mjs`의 공개 링크 처리부터 확인한다. 기존 공지의 수동 보완 명령은 `node scripts/airline-collection.mjs --dry-run INPUT.json`과 `--apply INPUT.json`이다. 입력은 한국 날짜 day, 새 객체 또는 수정 객체의 배열 entries, 직접 재확인한 ID 배열 unchanged, 공식 종료 ID 배열 closed를 사용한다. checked는 명령이 부여한다.
