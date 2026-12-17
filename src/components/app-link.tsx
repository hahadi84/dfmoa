"use client";

import NextLink, { type LinkProps } from "next/link";
import { useRef, type AnchorHTMLAttributes, type PropsWithChildren } from "react";
import { needsNewAdDocument } from "@/lib/adsense-browser";

type AppLinkProps = PropsWithChildren<
  LinkProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps>
>;

export default function Link({ children, onNavigate, ...props }: AppLinkProps) {
  const anchor = useRef<HTMLAnchorElement>(null);
  return (
    <NextLink prefetch={false} {...props} ref={anchor} onNavigate={event => {
      const destination = anchor.current;
      if (!destination || destination.origin !== window.location.origin || !needsNewAdDocument(destination.pathname)) {
        onNavigate?.(event);
        return;
      }
      event.preventDefault();
      let cancelled = false;
      onNavigate?.({ preventDefault: () => { cancelled = true; } });
      if (!cancelled) {
        if (props.replace) window.location.replace(destination.href);
        else window.location.assign(destination.href);
      }
    }}>
      {children}
    </NextLink>
  );
}
