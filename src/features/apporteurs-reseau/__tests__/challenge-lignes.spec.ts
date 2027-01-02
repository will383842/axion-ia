// Ce que chaque vente ajoute : une seule soustraction, ici. Seuils et montants INVENTÉS.
import { describe, expect, it } from "vitest";

import { lignesDesNiveaux2027, ventesSansTrou } from "../challenge-lignes";

const n = (seuil: number, euros: number) => ({ seuil, montantHtCents: euros * 100 });
const SIX = [n(1, 110), n(2, 220), n(3, 330), n(4, 440), n(8, 900), n(12, 1700)];

describe("lignesDesNiveaux2027", () => {
  it("chaque niveau : son ajout sur le précédent, et le total à ce niveau", () => {
    expect(lignesDesNiveaux2027(SIX)).toEqual(
      [
        [1, 110, 110],
        [2, 110, 220],
        [3, 110, 330],
        [4, 110, 440],
        [8, 460, 900],
        [12, 800, 1700],
      ].map(([seuil, ajout, total]) => ({
        seuil,
        ajoutHtCents: ajout! * 100,
        totalHtCents: total! * 100,
      })),
    );
  });

  it("un seul niveau : il ajoute tout son montant", () => {
    expect(lignesDesNiveaux2027([n(1, 110)])).toEqual([
      { seuil: 1, ajoutHtCents: 11000, totalHtCents: 11000 },
    ]);
  });

  it("liste vide : aucune ligne", () => {
    expect(lignesDesNiveaux2027([])).toEqual([]);
  });
});

describe("ventesSansTrou : quand un autre challenge se dit vente par vente", () => {
  const suite = (k: number) => Array.from({ length: k }, (_, i) => n(i + 1, (i + 1) * 70));
  it("au moins cinq niveaux, chaque seuil de 1 à n : oui", () => {
    expect(ventesSansTrou(suite(5))).toBe(true);
    expect(ventesSansTrou(suite(10))).toBe(true);
  });
  it.each([
    ["quatre niveaux", suite(4)],
    ["un trou", SIX],
    ["ne commence pas à 1", suite(6).slice(1)],
    ["1, 3, 5", [n(1, 70), n(3, 290), n(5, 610)]],
    ["vide", []],
  ])("%s : non", (_nom, l) => expect(ventesSansTrou(l)).toBe(false));
});
