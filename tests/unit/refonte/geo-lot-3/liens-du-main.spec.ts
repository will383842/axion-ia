/**
 * Contrôle des liens des tests e2e de la refonte (`tests/e2e/refonte/liens-du-main.ts`) : plus rapide sur un runner
 * chargé (HEAD, lots de 12, délai proportionnel), sans rien céder : chaque lien est demandé, et un lien cassé le reste.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  BUDGET_PAR_LOT_MS,
  LOT_LIENS,
  budgetLiensMs,
  statutsDesLiens,
  type Demandeur,
} from "../../../e2e/refonte/liens-du-main";

function demandeur(
  head: (h: string) => number | Error,
  get: (h: string) => number,
): Demandeur & { journal: string[]; enVolMax: number } {
  let enVol = 0;
  const d = {
    journal: [] as string[],
    enVolMax: 0,
    async head(h: string) {
      d.journal.push(`HEAD ${h}`);
      enVol += 1;
      d.enVolMax = Math.max(d.enVolMax, enVol);
      await Promise.resolve();
      enVol -= 1;
      const r = head(h);
      if (r instanceof Error) throw r;
      return r;
    },
    async get(h: string) {
      d.journal.push(`GET ${h}`);
      return get(h);
    },
  };
  return d;
}

const LIENS = Array.from({ length: 30 }, (_, i) => `/fr/page-${i}`);

describe("liens des pages v2027 : contrôle robuste, pas affaibli", () => {
  it("chaque lien est demandé, dans l'ordre, et un HEAD < 400 suffit (aucun GET en plus)", async () => {
    const d = demandeur(
      () => 200,
      () => 200,
    );
    const statuts = await statutsDesLiens(LIENS, d);
    expect(statuts.map((s) => s.href)).toEqual(LIENS);
    expect(statuts.every((s) => s.statut === 200 && s.methode === "HEAD")).toBe(true);
    expect(d.journal.filter((l) => l.startsWith("GET"))).toEqual([]);
  });

  it("lots de 12 : jamais plus de 12 requêtes en vol, et plus que les 6 d'avant", async () => {
    const d = demandeur(
      () => 200,
      () => 200,
    );
    await statutsDesLiens(LIENS, d);
    expect(LOT_LIENS).toBe(12);
    expect(d.enVolMax).toBe(12);
  });

  it("un lien cassé reste cassé : HEAD 404 est rejoué en GET, et le 404 du GET est rendu", async () => {
    const d = demandeur(
      (h) => (h === "/fr/page-7" ? 404 : 200),
      () => 404,
    );
    const statuts = await statutsDesLiens(LIENS, d);
    const casse = statuts.filter((s) => s.statut >= 400);
    expect(casse).toEqual([{ href: "/fr/page-7", statut: 404, methode: "GET" }]);
    expect(d.journal).toContain("GET /fr/page-7");
  });

  it("un HEAD refusé (405) ou en erreur ne rend jamais un lien bon tout seul : le GET fait foi", async () => {
    const d = demandeur(
      (h) => (h === "/fr/page-1" ? 405 : h === "/fr/page-2" ? new Error("délai dépassé") : 200),
      (h) => (h === "/fr/page-1" ? 200 : 500),
    );
    const statuts = await statutsDesLiens(LIENS.slice(0, 4), d);
    expect(statuts[1]).toEqual({ href: "/fr/page-1", statut: 200, methode: "GET" });
    expect(statuts[2]).toEqual({ href: "/fr/page-2", statut: 500, methode: "GET" });
  });

  it("le délai du test grandit avec le nombre de liens", () => {
    expect(budgetLiensMs(0)).toBe(0);
    expect(budgetLiensMs(1)).toBe(BUDGET_PAR_LOT_MS);
    expect(budgetLiensMs(12)).toBe(BUDGET_PAR_LOT_MS);
    expect(budgetLiensMs(90)).toBe(8 * BUDGET_PAR_LOT_MS);
  });

  it("outils.ts : délai allongé, un statut exigé par lien, seuil < 400 inchangé", () => {
    const src = readFileSync(resolve(__dirname, "../../../e2e/refonte/outils.ts"), "utf8");
    const fn = src.slice(src.indexOf("export async function verifierLiensDuMain"));
    const corps = fn.slice(0, fn.indexOf("\n}\n"));
    expect(corps).toContain("info.setTimeout(info.timeout + budgetLiensMs(hrefs.length))");
    expect(corps).toContain("expect(statuts).toHaveLength(hrefs.length)");
    expect(corps).toContain("toBeLessThan(400)");
    expect(corps).toContain("maxRedirects: 5");
  });
});
