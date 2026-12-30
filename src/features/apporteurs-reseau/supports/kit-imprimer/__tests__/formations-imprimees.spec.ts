// La liste imprimée suit le catalogue : ajouter, retirer ou renommer une formation fait rougir cet essai. Il faut
// alors corriger `formations-imprimees.ts` ET refaire le document imprimé (dépliant, verso du flyer Formations).
import { describe, expect, it } from "vitest";

import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";

import { FORMATIONS_IMPRIMEES } from "../formations-imprimees";

const imprimees = FORMATIONS_IMPRIMEES.flatMap((g) => g.lignes);

describe("la liste des formations imprimée", () => {
  it("reprend exactement le catalogue : mêmes identifiants, mêmes titres", () => {
    const catalogue = FORMATIONS_V2.map((f) => [f.id, f.titreFr]).sort();
    expect(imprimees.map((l) => [l.id, l.titre]).sort()).toEqual(catalogue);
  });

  it("n'imprime chaque formation qu'une fois, sous un libellé non vide", () => {
    expect(new Set(imprimees.map((l) => l.id)).size).toBe(imprimees.length);
    expect(new Set(imprimees.map((l) => l.libelle)).size).toBe(imprimees.length);
    expect(imprimees.every((l) => l.libelle.length > 0)).toBe(true);
  });

  it("range chaque formation dans le groupe de sa catégorie, sans aucun prix", () => {
    const groupes = { generale: 0, metier: 1, secteur: 2 } as const;
    for (const f of FORMATIONS_V2) {
      const rang = f.categorie ? groupes[f.categorie] : 3;
      expect(FORMATIONS_IMPRIMEES[rang]?.lignes.some((l) => l.id === f.id)).toBe(true);
    }
    expect(JSON.stringify(FORMATIONS_IMPRIMEES)).not.toMatch(/€|\bHT\b/);
  });
});
