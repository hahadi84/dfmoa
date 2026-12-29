"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { ExternalLink } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { jaGimhaePickup as guide } from "@/lib/busan-guides";

type Props = {
  store: "shilla" | "lotte";
  purpose: "pickup" | "order";
  children: string;
};

// Lotte redirects by device, not by viewport width. The same menu number
// means pickup on desktop and order deadlines on mobile.
const subscribe = () => () => {};
const lotteDevice = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? "mobile" : "desktop";
const serverDevice = () => "unknown" as const;

export function GimhaeOfficialLink({ store, purpose, children }: Props) {
  const device = useSyncExternalStore(subscribe, lotteDevice, serverDevice);
  const link = useRef<HTMLAnchorElement>(null);
  const seen = useRef(false);
  const pickup = purpose === "pickup";
  const lotte = pickup ? guide.lottePickup : guide.lotteOrder;
  const href = store === "shilla" ? (pickup ? guide.shillaPickup : guide.shillaOrder)
    : device === "unknown" ? guide.lotteHelp : lotte[device];
  const source = pickup ? "gimhae_pickup" : "gimhae_order_deadline";

  useEffect(() => {
    const element = link.current;
    if (!element || seen.current || !("IntersectionObserver" in window)) return;
    let visible = false;
    function recordView() {
      if (!visible || seen.current || document.visibilityState !== "visible") return;
      seen.current = true;
      observer.disconnect();
      trackEvent("shopping_pickup_view", { language: "ja", store, source_page: source });
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.5;
      recordView();
    }, { threshold: 0.5 });
    observer.observe(element);
    document.addEventListener("visibilitychange", recordView);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", recordView);
    };
  }, [store, source]);

  return <a ref={link} href={href} onClick={() =>
    trackEvent("shopping_branch_open", { language: "ja", store, source_page: source })
  }>{children}<ExternalLink size={15} aria-hidden /></a>;
}
