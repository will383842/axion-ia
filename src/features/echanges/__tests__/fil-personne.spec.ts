// Lot L6 : réunir les fils des demandes d'une personne (fonction pure).
import { describe, expect, it } from "vitest";

import type { EntreeFil, Fil } from "../fil-conversation";
import { reunirFils } from "../fil-personne";

const e = (
  cle: string,
  source: EntreeFil["source"],
  sens: EntreeFil["sens"],
  date: string,
): EntreeFil => ({
  cle,
  source,
  sens,
  date: new Date(date),
  titre: cle,
  texte: null,
  citation: null,
  automatique: false,
  autreExpediteur: false,
  pieceJointe: false,
  lienZoho: null,
});

describe("reunirFils", () => {
  it("met envoyés et reçus de toutes les demandes dans l'ordre du temps", () => {
    const f1: Fil = {
      enPanne: [],
      entrees: [
        e("d1", "demande", "recu", "2026-12-01T09:00:00Z"),
        e("r1", "recues", "recu", "2026-12-04T09:00:00Z"),
      ],
    };
    const f2: Fil = {
      enPanne: [],
      entrees: [
        e("d2", "demande", "recu", "2026-12-02T09:00:00Z"),
        e("c2", "console", "envoye", "2026-12-03T09:00:00Z"),
      ],
    };
    expect(reunirFils([f1, f2]).entrees.map((x) => x.cle)).toEqual(["d1", "d2", "c2", "r1"]);
  });

  it("ne double pas une clé et annonce les sources en panne", () => {
    const a = e("d1", "demande", "recu", "2026-12-01T09:00:00Z");
    const r = reunirFils([
      { enPanne: ["zoho"], entrees: [a] },
      { enPanne: ["recues", "zoho"], entrees: [a] },
    ]);
    expect(r.entrees).toHaveLength(1);
    expect(r.enPanne).toEqual(["zoho", "recues"]);
  });

  it("aucun fil : rien, sans panne", () => {
    expect(reunirFils([])).toEqual({ entrees: [], enPanne: [] });
  });
});
