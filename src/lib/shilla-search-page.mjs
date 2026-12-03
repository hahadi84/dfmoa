import { load } from "cheerio";

// The guest search page supplies its form settings either in the form or in ACC.config.
export function readShillaSearchPage(html) {
  const $ = load(html);
  const csrfToken = $('input[name="CSRFToken"]').val() ||
    html.match(/ACC\.config\.CSRFToken\s*=\s*["']([^"']+)["']/)?.[1];
  const exchangeRate = Number(String($("#exchangeRate").val() ?? "").replaceAll(",", ""));
  return { csrfToken, exchangeRate: Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : undefined };
}
