/**
 * DS-20 — aucune entrée du menu V10 ne doit mener à une route sans `page.tsx` (404 en console).
 * Tous les interrupteurs sont allumés : on lit ce que la barre recevrait au pire.
 */
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

import { entreesApporteursV10 } from "@/features/apporteurs-reseau/design-v10/entrees-console-v10";
import { buildAdminNav } from "@/lib/admin-nav";

const CLES = [
  "APPORTEUR_CONSOLE_V10_ENABLED",
  "APPORTEUR_PILOTAGE_CONSOLE_ENABLED",
  "APPORTEUR_RETOURS_ENABLED",
  "APPORTEUR_CHALLENGES_CONSOLE_ENABLED",
] as const;

afterEach(() => {
  for (const c of CLES) delete process.env[c];
});

const RACINE = "src/app/[locale]/(admin)/[adminPrefix]";

/**
 * Pages servies par une route dynamique, admises une à une : un `[id]` ne doit pas absorber en silence
 * `/apporteurs/pilotage` ou `/apporteurs/retours` (c'est la faute que ce test traque).
 */
const SERVIES_PAR_UNE_ROUTE_DYNAMIQUE = ["imprimes/trame-echange-apporteur"];

function pageExiste(chemin: string): boolean {
  return (
    existsSync(`${RACINE}/${chemin}/page.tsx`) || SERVIES_PAR_UNE_ROUTE_DYNAMIQUE.includes(chemin)
  );
}

describe("menu V10 : chaque entrée du groupe apporteurs a sa page", () => {
  it("tout allumé, chaque href a un page.tsx dans src/app", () => {
    for (const c of CLES) process.env[c] = "true";
    const entrees = entreesApporteursV10();
    expect(entrees).toBeDefined();
    const manquantes = buildAdminNav("p", { apporteursV10: entrees })
      .filter((i) => i.group === "apporteurs")
      .map((i) => i.href)
      .filter((href) => !pageExiste(href.replace(/^\/fr\/p\//, "")));
    expect(manquantes).toEqual([]);
  });
});
