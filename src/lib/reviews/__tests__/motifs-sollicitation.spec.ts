import { describe, expect, it } from "vitest";
import { MOTIFS_REVOCATION_INVITATION } from "../config";
import { MOTIFS_JAMAIS_RESOLLICITER } from "../demandes";
import {
  effetMotifRevocation,
  effetsDesMotifs,
  LIBELLE_MOTIF_REVOCATION,
  motifBloqueAdresse,
} from "../motifs-sollicitation";

describe("motifs « Ne pas solliciter » (L13)", () => {
  it("« Autre raison » (motif par défaut) n'écarte que la prestation, et l'écran le dit", () => {
    expect(motifBloqueAdresse("autre")).toBe(false);
    expect(effetMotifRevocation("autre")).toMatch(/cette prestation seulement/i);
  });
  it("les motifs qui bloquent l'adresse suivent exactement MOTIFS_JAMAIS_RESOLLICITER", () => {
    for (const m of MOTIFS_REVOCATION_INVITATION) {
      expect(motifBloqueAdresse(m)).toBe(
        (MOTIFS_JAMAIS_RESOLLICITER as readonly string[]).includes(m),
      );
      if (motifBloqueAdresse(m)) expect(effetMotifRevocation(m)).toMatch(/aucune autre prestation/);
    }
  });
  it("chaque motif a un libellé et un effet", () => {
    const l = effetsDesMotifs();
    expect(l.map((x) => x.motif)).toEqual([...MOTIFS_REVOCATION_INVITATION]);
    for (const x of l) {
      expect(x.libelle).toBe(LIBELLE_MOTIF_REVOCATION[x.motif]);
      expect(x.effet.length).toBeGreaterThan(20);
    }
  });
});
