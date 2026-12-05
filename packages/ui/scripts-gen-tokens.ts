// Regenerates src/tokens.css from src/tokens.ts. Run: pnpm --filter @mtk/ui gen
import { writeFileSync } from "node:fs";
import { statCards, themes, toCssVariables } from "./src/tokens.ts";

function statCardVariables(): string {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(statCards)) {
    for (const part of ["from", "to", "text", "icon"] as const) lines.push(`  --mtk-stat-${k}-${part}: ${v[part]};`);
  }
  return lines.join("\n");
}

const css = `/* GENERATED from tokens.ts — do not edit by hand. */
:root, [data-theme="light"] {
${toCssVariables(themes.light)}
}
[data-theme="dark"] {
${toCssVariables(themes.dark)}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {
${toCssVariables(themes.dark).replace(/^/gm, "  ")}
  }
}
/* Stat cards (gradient + text), same in both themes. */
:root {
${statCardVariables()}
}
/* High contrast follows the OS: real borders and system colours, no shadow-only cues. */
@media (forced-colors: active) {
  :root { --mtk-border: CanvasText; --mtk-focus: Highlight; }
}
`;
writeFileSync(new URL("./src/tokens.css", import.meta.url), css);
console.log("tokens.css written");
