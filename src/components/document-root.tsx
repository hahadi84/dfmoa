"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

const homeLanguages: Record<string, string> = {
  "/en": "en",
  "/ja": "ja",
  "/zh": "zh-Hans",
};

export function DocumentRoot({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const path = pathname?.replace(/\/$/, "") ?? "";
  return <html lang={homeLanguages[path] ?? "ko"}>{children}</html>;
}
