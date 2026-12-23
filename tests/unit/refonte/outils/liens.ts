import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { reglesDeRedirection } from "../../../../src/lib/redirections/regles-next";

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

/**
 * Règles de redirection réellement servies : `next.config.ts` ne fait qu'appeler `reglesDeRedirection`.
 * On les évalue (au lieu de lire du texte) pour voir aussi les règles générées.
 */
export function reglesDuSite() {
  return reglesDeRedirection(
    readdirSync(resolve(RACINE, "src/app"), { withFileTypes: true })
      .filter((d) => d.isDirectory() && !/^[[(_]/.test(d.name))
      .map((d) => d.name),
  );
}

/** Sources des redirections du site. */
export function sourcesDeRedirection(): string[] {
  return reglesDuSite().map((r) => r.source);
}

/** Vrai si `href` est une page sur disque (locale française) OU la source d'une redirection du site. */
export function lienResolu(href: string): boolean {
  const h = href.split(/[?#]/)[0] ?? "";
  if (pageSurDisque("src/app/[locale]", h)) return true;
  return sourcesDeRedirection().some((s) => s === h || s === `/fr${h}`);
}
