import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const RACINE = resolve(__dirname, "../../../..");

/** Une page existe sur disque sous `base` (un segment dynamique `[slug]` couvre un slug inconnu : limite assumée). */
export function pageSurDisque(base: string, href: string): boolean {
  let dir = resolve(RACINE, base);
  for (const seg of href.split("/").filter(Boolean)) {
    const direct = resolve(dir, seg);
    if (existsSync(direct)) {
      dir = direct;
      continue;
    }
    const dyn = existsSync(dir) ? readdirSync(dir).find((n) => /^\[[^.\]]+\]$/.test(n)) : undefined;
    if (!dyn) return false;
    dir = resolve(dir, dyn);
  }
  return existsSync(resolve(dir, "page.tsx"));
}

/** Sources (`source`) des redirections déclarées dans `next.config.ts` (lecture du texte, sans l'exécuter). */
export function redirectionsDeNextConfig(): string[] {
  const src = readFileSync(resolve(RACINE, "next.config.ts"), "utf8");
  return [...src.matchAll(/source:\s*["'`]([^"'`]+)["'`]/g)].map((m) => m[1] ?? "");
}

/** Vrai si `href` est une page sur disque (locale française) OU la source d'une redirection de `next.config.ts`. */
export function lienResolu(href: string): boolean {
  const h = href.split(/[?#]/)[0] ?? "";
  if (pageSurDisque("src/app/[locale]", h)) return true;
  return redirectionsDeNextConfig().some((s) => s === h || s === `/fr${h}`);
}
