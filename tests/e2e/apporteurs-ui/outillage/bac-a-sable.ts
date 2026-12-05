// Armement du « bac à sable » des parcours apporteurs, IDENTIQUE pour toutes les spécs.
//
// Avant (constat du 2026-12-05, run 47485246413) : seule 11-espace-toutes-les-pages posait la variable en CI,
// et Playwright charge les fichiers dans l'ordre alphabétique dans le processus principal. Les spécs chargées
// AVANT la 11 (01 à 10) voyaient la variable absente et étaient sautées en silence ; celles d'après (12 à 17)
// la voyaient posée et jouaient. L'armement dépendait donc d'un nom de fichier.
//
// Désormais : chaque spéc appelle `sauterSansBacASable()` en tête de fichier. Le bac à sable est armé si
//   - on est en CI ET la base est LOCALE et porte `e2e`/`test`/`bac` dans son nom (Gate B), ou
//   - `APPORTEUR_BAC_A_SABLE=1` est posé à la main.
// Les gardes de `semer.ts` / `monde.ts` (base locale, nom de base de test, `=1` exact) restent entières.
// Les services externes (R2, ClamAV, SIRENE, e-mail) restent des faux ou sont absents : ce sont les spécs
// qui se sautent, avec leur motif écrit, quand un faux service manque (`r2Disponible()`, `redisReel()`…).
import { test } from "@playwright/test";

export function baseLocaleE2e(url: string | undefined = process.env["DATABASE_URL"]): boolean {
  try {
    const u = new URL(url ?? "");
    return ["localhost", "127.0.0.1"].includes(u.hostname) && /(e2e|test|bac)/i.test(u.pathname);
  } catch {
    return false;
  }
}

export function armerBacASable(): boolean {
  if (
    !!process.env["CI"] &&
    baseLocaleE2e() &&
    process.env["APPORTEUR_BAC_A_SABLE"] === undefined
  ) {
    process.env["APPORTEUR_BAC_A_SABLE"] = "1";
  }
  return process.env["APPORTEUR_BAC_A_SABLE"] === "1";
}

/** À appeler en tête de chaque spéc apporteur (portée du fichier). */
export function sauterSansBacASable(): void {
  test.skip(
    !armerBacASable(),
    "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1 (ou CI sur la base d'e2e locale)",
  );
}
