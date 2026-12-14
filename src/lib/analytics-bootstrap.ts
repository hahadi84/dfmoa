// Also serialized into the initial inline tag. Keep this function self-contained.
export function analyticsPageFields() {
  const { origin, pathname, search } = window.location;
  const params = new URLSearchParams(search);
  const isSearch = /\/search(?:\.html)?\/?$/.test(pathname);
  for (const name of Array.from(params.keys())) {
    if (isSearch || /^(q|query|search|search_term|keyword|email|phone|token|unsubscribe_token|user_id)$/i.test(name)
      || params.getAll(name).some(value => /@|(?:\d[ .-]?){10}/.test(value))) params.delete(name);
  }
  const suffix = params.toString();
  const path = pathname + (suffix ? "?" + suffix : "");
  return {
    page_path: path,
    page_location: origin + path,
    page_referrer: (document.referrer || "").split(/[?#]/)[0],
    page_title: isSearch ? "상품 검색 | 면세모아" : document.title,
  };
}

// Queue the first view before a client-only Suspense boundary can delay it.
// The route observer shares this marker so hydration never sends it twice.
export function analyticsBootstrap(tagId: string, measurementId: string) {
  const literal = (value: string) => JSON.stringify(value).replace(/</g, "\\u003c");
  return `
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
    window.gtag('js', new Date());
    var analyticsDebug = new URLSearchParams(window.location.search).get('debug_mode') === '1';
    var analyticsPage = (${analyticsPageFields.toString()})();
    window.gtag('config', ${literal(tagId)}, {
      ...analyticsPage,
      send_page_view: false,
      ...(analyticsDebug ? {debug_mode: true} : {})
    });
    if (window.__dfmoaPageViewLocation !== window.location.href) {
      window.gtag('event', 'page_view', {
        ...analyticsPage,
        send_to: ${literal(measurementId)},
        ...(analyticsDebug ? {debug_mode: true} : {})
      });
      window.__dfmoaPageViewLocation = window.location.href;
    }
  `;
}
