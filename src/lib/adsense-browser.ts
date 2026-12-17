import { ADSENSE_PUBLISHER, adChannelForPath, isAdSenseHost } from "@/lib/adsense-policy.mjs";
declare global { interface Window { adsbygoogle?: { push: (value: Record<string, never>) => unknown }; } }
let scriptReady: Promise<void> | null = null;

// Auto ads initialize once per document. Let a newly opened product load its
// own layout and URL without reinserting the script or refreshing any slots.
export function needsNewAdDocument(pathname: string): boolean {
  const { hostname, pathname: current } = window.location;
  if (!isAdSenseHost(hostname)) return false;
  const destination = pathname.replace(/\/+$/, "") || "/";
  const source = current.replace(/\/+$/, "") || "/";
  if (source === destination) return false;
  return adChannelForPath(source) !== adChannelForPath(destination)
    || /^\/(?:en\/|ja\/|zh\/)?product\/[^/]+$/.test(destination);
}

export function loadAdSense(): Promise<void> {
 if (typeof window === "undefined" || !isAdSenseHost(window.location.hostname)) return Promise.reject(new Error("AdSense is disabled on this host"));
 if (scriptReady) return scriptReady;
 scriptReady = new Promise((resolve,reject) => {
   const existing=document.querySelector<HTMLScriptElement>('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]');
   if(existing){ resolve(); return; }
   const script=document.createElement("script");
   script.id="dfmoa-adsense-script";script.async=true;script.crossOrigin="anonymous";
   const channel = adChannelForPath(window.location.pathname, document.documentElement.dataset.homeAdV1);
   if (channel) script.setAttribute("data-ad-channel", channel);
   script.src=`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_PUBLISHER}`;
   script.onload=()=>resolve();script.onerror=()=>reject(new Error("AdSense script unavailable"));
   document.head.appendChild(script);
 });
 return scriptReady;
}
