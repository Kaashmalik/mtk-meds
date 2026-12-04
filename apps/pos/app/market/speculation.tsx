"use client";

import { useEffect } from "react";
import { marketSpeculationRules } from "@mtk/domain";

/** Prerender likely next marketplace pages on Chromium only (feature-detected; other browsers are unaffected). */
export function SpeculationRules() {
  useEffect(() => {
    if (!(typeof HTMLScriptElement !== "undefined" && "supports" in HTMLScriptElement && HTMLScriptElement.supports("speculationrules"))) return;
    const s = document.createElement("script");
    s.type = "speculationrules";
    s.textContent = marketSpeculationRules();
    document.head.appendChild(s);
    return () => s.remove();
  }, []);
  return null;
}
