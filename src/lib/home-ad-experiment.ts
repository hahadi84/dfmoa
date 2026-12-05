// Runs with the existing analytics bootstrap before hydration and the first ad request.
export function homeAdExperimentBootstrap(measurementId: string) {
  const destination = JSON.stringify(measurementId).replace(/</g, "\\u003c");
  return `
    (function () {
      if (location.pathname !== "/" || !["www.dfmoa.com", "dfmoa.com"].includes(location.hostname)) return;
      if (!matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)").matches ||
          /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
          (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return;
      var root = document.documentElement;
      if (root.dataset.homeAdV1) return;
      var height;
      try {
        var key = "dfmoa:home-ad-height:v1";
        height = localStorage.getItem(key);
        if (height !== "90" && height !== "250") {
          height = (crypto.getRandomValues(new Uint8Array(1))[0] < 128) ? "90" : "250";
          localStorage.setItem(key, height);
        }
      } catch { return; }
      root.dataset.homeAdV1 = height;
      var params = { send_to: ${destination}, transport_type: "beacon" };
      var prefix = "home_ad_v1_" + height;
      window.gtag("event", prefix + "_view", params);
      var explored = false;
      function explore(href) {
        if (explored || location.pathname !== "/") return;
        var url = new URL(href, location.href);
        if (url.origin !== location.origin) return;
        var product = /^\\/product\\/[^/]+\\/?$/.test(url.pathname);
        var search = /^\\/search\\/?$/.test(url.pathname) && (url.searchParams.get("q") || "").trim();
        if (!product && !search) return;
        explored = true;
        window.gtag("event", prefix + "_explore", params);
      }
      window.__dfmoaHomeExplore = explore;
      function followLink(event) {
        if (event.defaultPrevented || event.altKey || (event.type === "auxclick" ? event.button !== 1 : event.button !== 0)) return;
        var link = event.target instanceof Element && event.target.closest("a[href]");
        if (link && !link.hasAttribute("download")) explore(link.href);
      }
      document.addEventListener("click", followLink, true);
      document.addEventListener("auxclick", followLink, true);
    })();
  `;
}
