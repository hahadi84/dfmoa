"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Shared, keyboard-accessible navigation for all four languages. */
export function AirportNavigation({ children, label, menuLabel }: {
  children: ReactNode; label: string; menuLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open]);
  const Icon = open ? X : Menu;
  return <div className="airport-navigation" ref={container} onKeyDown={(event) => {
    if (event.key === "Escape") {
      const group = event.currentTarget.querySelector<HTMLDetailsElement>("details[open]");
      if (group) {
        group.open = false;
        group.querySelector("summary")?.focus();
        return;
      }
      setOpen(false);
      event.currentTarget.querySelector<HTMLButtonElement>("button")?.focus();
    }
  }}>
    <button className="airport-menu-toggle" type="button" aria-expanded={open}
      aria-controls="airport-main-navigation" onClick={() => setOpen(!open)} aria-label={menuLabel}><Icon size={22} aria-hidden /><span>{menuLabel}</span></button>
    <nav id="airport-main-navigation" className="topnav" aria-label={label} data-open={open}
      onClick={(event) => { if ((event.target as HTMLElement).closest("a")) setOpen(false); }}>
      {children}
    </nav>
  </div>;
}
