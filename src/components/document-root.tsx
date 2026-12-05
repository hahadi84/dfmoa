"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

const routeLanguages: Record<string, string> = {
  en: "en",
  ja: "ja",
  zh: "zh-Hans",
};

export function DocumentRoot({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const locale = pathname?.split("/")[1] ?? "";
  // The desktop home experiment reserves its ad height on <html> before hydration.
  return <html suppressHydrationWarning lang={routeLanguages[locale] ?? "ko"}>{children}</html>;
}
