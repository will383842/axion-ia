// Lot 5-B4 : rétablir une prime ou un complément écarté, l'avoir d'une commande mixte, le prix copié.
// Montants INVENTÉS.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { avoirSurAutrePrestation, type JourneeLue } from "../challenge-constat";

const lue = (o: Partial<JourneeLue>): JourneeLue =>
  ({
    apporteurId: "a",
    netHtCents: 100_000,
    netJourneesCents: 100_000,
    brutJourneesCents: 100_000,
    ...o,
  }) as JourneeLue;

describe("avoir sur une commande mixte, prime rétablie", () => {
  it("le reste payé couvre les Journées : l'avoir va sur l'autre prestation", () => {
    const l = lue({ netHtCents: 140_000, netJourneesCents: 48_000, brutJourneesCents: 140_000 });
    expect(avoirSurAutrePrestation(l).netJourneesCents).toBe(140_000);
  });
  it.each([
    [
      "le reste ne couvre plus les Journées",
      { netHtCents: 90_000, netJourneesCents: 30_000, brutJourneesCents: 140_000 },
    ],
    ["commande sans autre prestation", { netHtCents: 70_000, netJourneesCents: 70_000 }],
    ["prix de ligne manquant", { netJourneesCents: null }],
  ])("%s : rien ne change", (_, o) => {
    const l = lue(o);
    expect(avoirSurAutrePrestation(l)).toBe(l);
  });
  it("le constat ne l'applique qu'aux primes marquées rétablies", () => {
    const src = readFileSync("src/features/apporteurs-reseau/challenge-constat.ts", "utf8");
    expect(src).toContain("retablies.has(l.apporteurId) ? avoirSurAutrePrestation(l) : l");
  });
});
