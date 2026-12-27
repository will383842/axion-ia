// @vitest-environment node
/** Ce qui compte comme un PLACEMENT dans le journal de rattachement. L'exploration complète est dans
 * `toute-suite-de-fusions-se-defait-juste.spec.ts`. */

import { describe, expect, it } from "vitest";

import {
  elementsEncorePortes,
  placementsDesPropositions,
  placementsDesRendezVous,
} from "../appartenance-fusion";

const jour = (n: number) => new Date(Date.UTC(2027, 0, n));
const ev = (action: string, n: number, ancien: string | null, nouveau: string) => ({
  rencontreId: "r",
  action,
  ancienClientId: ancien,
  nouveauClientId: nouveau,
  survenuLe: jour(n),
});

describe("les placements", () => {
  it("un rendez-vous : « Déplacer » seul, jamais ce qu'écrivent « Fusionner » et « Défaire »", () => {
    const machine = [ev("fusionne", 3, "a", "b"), ev("annule", 4, "b", "a")];
    expect(placementsDesRendezVous(machine).size).toBe(0);
    const tous = [ev("deplace", 2, "b", "x"), ev("deplace", 1, "a", "b"), ...machine];
    expect(placementsDesRendezVous(tous).get("r")).toEqual(jour(2));
  });

  it("une proposition : le calcul qui change de fiche, pas celui qui la confirme", () => {
    const suite = [ev("propose", 1, null, "a"), ev("propose", 2, "a", "b")];
    const confirme = ev("propose", 3, null, "b");
    expect(placementsDesPropositions([confirme, ...suite]).get("r")).toEqual(jour(1));
    const change = ev("propose", 4, null, "c");
    expect(placementsDesPropositions([change, confirme, ...suite]).get("r")).toEqual(jour(4));
  });
});

it("un élément placé après la fusion n'est plus porté par elle", () => {
  const f = { id: "f", le: jour(2), defaiteLe: null, elements: new Set(["r", "s"]) };
  expect(elementsEncorePortes(f, [], new Map([["r", jour(3)]]))).toEqual(["s"]);
  expect(elementsEncorePortes(f, [], new Map([["r", jour(1)]]))).toEqual(["r", "s"]);
});
