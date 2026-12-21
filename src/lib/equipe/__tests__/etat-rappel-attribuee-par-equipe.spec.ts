// Une demande attribuée par l'équipe (console) est terminée « attribuée », quel que soit son régime.
import { describe, expect, it } from "vitest";

import { etatRappel, type LigneRappel } from "@/lib/equipe/etat-rappel";

const C = { emailNonRemis: false, prenom: "Camille" };
const T = (s: string) => new Date(`2026-12-16T${s}:00Z`); // mercredi
const ligne = (p: Partial<LigneRappel> = {}): LigneRappel => ({
  informe: "avec_coordonnees",
  creeAt: T("09:50"),
  transmiseAt: T("09:50"),
  fenetreRappelFinAt: null,
  rappelPersonneAt: null,
  repriseAt: null,
  repriseMotif: null,
  rappelAxionAt: null,
  rappelAxionIssue: null,
  relance1At: null,
  relance2At: null,
  relancesMotif: null,
  calendlyEventId: null,
  issue: "en_cours",
  ...p,
});
const etat = (l: LigneRappel) => etatRappel(l, C, T("10:00"));

describe("etatRappel : attribution de l'équipe, tous régimes", () => {
  it("ancien régime (vide ou garde_v3) : attribuée par l'équipe → terminée « attribuee »", () => {
    for (const regime of [null, "", "garde_v3"]) {
      expect(etat(ligne({ regime, attribueeParEquipe: true }))).toMatchObject({
        phase: "termine",
        motifFin: "attribuee",
      });
    }
  });
  it("ancien régime sans attribution : inchangé (jamais « attribuee »)", () => {
    for (const attribueeParEquipe of [undefined, false]) {
      const e = etat(
        ligne({
          regime: null,
          ...(attribueeParEquipe === undefined ? {} : { attribueeParEquipe }),
        }),
      );
      expect(e.motifFin).not.toBe("attribuee");
      expect(e.phase).not.toBe("termine");
    }
  });
  it("régime appel : toujours « attribuee » (par l'état d'appel ou par l'attribution écrite)", () => {
    expect(etat(ligne({ regime: "appel_v4", appelEtat: "attribuee" })).motifFin).toBe("attribuee");
    expect(etat(ligne({ regime: "appel_v4", attribueeParEquipe: true })).motifFin).toBe(
      "attribuee",
    );
  });
  it("une demande déjà terminée par son issue garde son motif d'issue", () => {
    expect(etat(ligne({ issue: "devis", attribueeParEquipe: true })).motifFin).toBe("issue");
  });
});
