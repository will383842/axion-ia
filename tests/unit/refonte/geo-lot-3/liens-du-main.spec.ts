/**
 * Contrôle des liens des tests e2e de la refonte : le délai grandit avec le nombre de liens, et le contrôle ne cède
 * rien (chaque lien demandé, un HEAD en échec tranché par le GET, seuil < 400). Le comportement des requêtes est prouvé
 * sur un vrai serveur par `tests/e2e/refonte/outils.spec.ts` ; ici, on verrouille le délai et la forme du contrôle.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  BUDGET_PAR_TRANCHE_MS,
  LIENS_PAR_TRANCHE,
  budgetLiensMs,
} from "../../../e2e/refonte/liens-du-main";

describe("liens des pages v2027 : contrôle robuste, pas affaibli", () => {
  it("le délai du test grandit avec le nombre de liens", () => {
    expect(budgetLiensMs(0)).toBe(0);
    expect(budgetLiensMs(1)).toBe(BUDGET_PAR_TRANCHE_MS);
    expect(budgetLiensMs(LIENS_PAR_TRANCHE)).toBe(BUDGET_PAR_TRANCHE_MS);
    expect(budgetLiensMs(90)).toBe(8 * BUDGET_PAR_TRANCHE_MS);
  });

  it("outils.ts : délai allongé, un statut exigé par lien, seuil < 400, GET qui tranche", () => {
    const src = readFileSync(resolve(__dirname, "../../../e2e/refonte/outils.ts"), "utf8");
    const extrait = (debut: string) => {
      const i = src.indexOf(debut);
      expect(i, debut).toBeGreaterThan(-1);
      const fn = src.slice(i);
      return fn.slice(0, fn.indexOf("\n}\n"));
    };
    const verifier = extrait("export async function verifierLiensDuMain");
    expect(verifier).toContain("info.setTimeout(info.timeout + budgetLiensMs(hrefs.length))");
    expect(verifier).toMatch(/expect\(statuts\.size, .+\)\.toBe\(hrefs\.length\)/);
    expect(verifier).toContain("statut >= 400");
    expect(verifier).toContain("toEqual([])");
    const statut = extrait("async function statutDuLien");
    expect(statut).toContain("maxRedirects: 5");
    expect(statut).toContain("if (tete.status() < 400) return tete.status();");
    expect(statut).toContain("page.request.get(href, options)");
  });
});
