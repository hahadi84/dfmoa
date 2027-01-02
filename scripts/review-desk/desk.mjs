// Assembled with amount.mjs as a single offline module by renderDesk.
const byId = id => document.getElementById(id);
const targets = JSON.parse(byId("data").textContent);
const confirmed = new Map();
const kst = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "medium" });
const showTime = time => kst.format(new Date(time));
const won = amount => amount.toLocaleString("ko-KR") + "원";
const compact = text => text.toLowerCase().replace(/\s/g, "");
const rows = targets.map(task => {
  const { identity, prior, shop, query, code } = task;
  const row = byId("item").content.firstElementChild.cloneNode(true);
  const find = selector => row.querySelector(selector);
  find("a").href = identity.url;
  find("a span").textContent = shop + (code ? " 공식 상품 열기" : " 공식 검색 열기");
  if (task.brandUrl) {
    const brand = find("a").cloneNode(true);
    brand.href = task.brandUrl;
    brand.querySelector("span").textContent = "브랜드관";
    find(".links").append(brand);
  }
  if (task.shillaUrl) {
    const shilla = find("a").cloneNode(true);
    shilla.href = task.shillaUrl;
    shilla.querySelector("span").textContent = "신라 대조용";
    find(".links").append(shilla);
  }
  find("h2").textContent = query;
  find(".title").textContent = identity.brand + " · " + identity.title;
  find(".codes").textContent = code ? "상품 코드 " + code + " · 품번 " + identity.manufacturerRef : "검색 결과에서 위 상품명과 단품 여부 대조";
  const last = prior.soldOut ? "품절" : prior.priceKrw ? won(prior.priceKrw) : "재고 미확인";
  find(".previous").textContent = "이전 기록 " + showTime(prior.checkedAt) + " · " + last;
  if (task.detailDenied) find(".previous").textContent += " · 자동 조회 406";
  if (task.needsPair) {
    find(".deadline").hidden = false;
    find(".deadline").textContent = task.pairUntil && task.pairUntil >= Date.now()
      ? "비교 복구 · " + showTime(task.pairUntil) + " KST까지 확인" : "24시간 경과 · 두 곳 모두 재확인";
  } else if (task.otherUntil) {
    find(".deadline").hidden = false;
    find(".deadline").textContent = task.otherUntil >= Date.now()
      ? "다른 면세점과 비교해 갱신 가능 · " + showTime(task.otherUntil) + " KST까지"
      : "한 곳만 갱신하면 비교가 중단됩니다. 다른 면세점도 함께 확인하세요.";
  }
  if (task.comparisonUntil || task.lostAt) {
    const notice = find(".deadline");
    const end = task.comparisonUntil ?? task.lostAt;
    const expired = Date.now() > end;
    const instruction = notice.hidden || expired ? "두 곳 모두 재확인" : notice.textContent;
    notice.hidden = false;
    notice.textContent = showTime(end) + (expired ? " KST 비교 만료 · " : " KST 비교 만료 예정 · ") + instruction;
  }
  const price = find(".amount"), sold = find("[type=checkbox]"), action = find("button"), feedback = find(".feedback");
  function refresh() {
    const saved = confirmed.get(task);
    const pair = parsePriceLine(price.value);
    price.disabled = sold.checked || !!saved;
    sold.disabled = !!saved;
    action.disabled = !saved && !sold.checked && !pair;
    row.classList.toggle("done", !!saved);
    action.textContent = saved ? "확인 취소" : "지금 확인";
    feedback.classList.toggle("error", !sold.checked && !!price.value && !pair);
    feedback.textContent = saved ? showTime(saved.checkedAt) + " 확인 완료" :
      sold.checked ? "가격 없이 품절로 기록합니다." :
      pair ? "$" + pair.priceUsd.toFixed(2) + " · " + won(pair.priceKrw) :
      price.value ? "달러와 원화가 한 쌍인 판매가만 입력하세요." : "";
  }
  price.oninput = refresh;
  if (identity.store === "shinsegae" && code) {
    price.placeholder = "판매가 또는 상품 상세 복사";
    price.onpaste = event => {
      const text = event.clipboardData?.getData("text/plain");
      if (!text || parsePriceLine(text)) return;
      event.preventDefault();
      const pair = parseShinsegaeSelection(text, identity);
      price.value = pair ? "$" + pair.priceUsd + " " + pair.priceKrw + "원" : "";
      refresh();
      if (pair) {
        feedback.textContent = "상품 대조 완료 · " + feedback.textContent;
      } else {
        feedback.classList.add("error");
        feedback.textContent = "상품명·품번·상품 코드와 판매가 한 쌍, 바로구매 표시를 확인하세요.";
      }
    };
  }
  sold.onchange = () => { price.value = ""; refresh(); };
  action.onclick = () => {
    if (confirmed.has(task)) {
      confirmed.delete(task);
    } else {
      const amounts = sold.checked ? {} : parsePriceLine(price.value);
      if (!amounts) return;
      confirmed.set(task, { ...identity, soldOut: sold.checked, ...amounts, checkedAt: new Date().toISOString() });
    }
    refresh();
    filter();
  };
  byId("tasks").append(row);
  return { task, row, search: compact([query, identity.title, identity.brand, code, identity.manufacturerRef].join(" ")) };
});

function filter() {
  const shop = byId("shop").value, state = byId("state").value, query = compact(byId("query").value);
  const now = Date.now();
  let count = 0;
  for (const { task, row, search } of rows) {
    const done = confirmed.has(task);
    const lost = task.lostAt || (task.comparisonUntil && task.comparisonUntil < now);
    const expiring = task.comparisonUntil >= now && task.comparisonUntil <= now + 86400000;
    row.hidden = (shop && task.identity.store !== shop) || !search.includes(query) ||
      (state === "expiring" && !expiring) ||
      (state === "pair" && !task.needsPair && task.reason !== "comparison_split" && !lost) ||
      (state === "denied" && !task.needsReview) ||
      (state && (state === "done") !== done);
    if (!row.hidden) count++;
  }
  byId("empty").hidden = count > 0;
  byId("progress").textContent = confirmed.size + " / " + rows.length + "건 확인";
  byId("download").disabled = !confirmed.size;
}
for (const id of ["shop", "state", "query"]) byId(id).oninput = filter;
filter();
byId("download").onclick = () => {
  const json = JSON.stringify([...confirmed.values()], null, 2);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  a.download = "dfmoa-" + showTime(Date.now()).replace(/\D/g, "") + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
