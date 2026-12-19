// etatRappel lit les états du régime appel (et un régime inconnu) sans erreur ; vide et garde_v3 inchangés.
import { describe, expect, it } from "vitest";

import { etatRappel, type LigneRappel } from "@/lib/equipe/etat-rappel";

const C = { emailNonRemis: false, prenom: "Camille" };
const T = (s: string) => new Date(`2026-12-16T${s}:00Z`); // mercredi
const ligne = (p: Partial<LigneRappel> = {}): LigneRappel => ({
  informe: "avec_coordonnees",
  creeAt: T("08:00"),
  transmiseAt: T("08:00"),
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

describe("etatRappel : régime appel", () => {
  it("appel pris → rappelé", () => {
    const e = etatRappel(ligne({ regime: "appel_v4", appelPrisAt: T("09:00") }), C, T("10:00"));
    expect(e).toMatchObject({ phase: "rappele", rang: 5 });
  });
  it("option ouverte → fenêtre jusqu'à son terme", () => {
    const e = etatRappel(ligne({ regime: "appel_v4", appelJusquAt: T("12:00") }), C, T("10:00"));
    expect(e).toMatchObject({ phase: "fenetre", rang: 3, finFenetre: T("12:00") });
  });
  it("option échue sans appel → à l'équipe maintenant", () => {
    const e = etatRappel(ligne({ regime: "appel_v4", appelJusquAt: T("09:00") }), C, T("09:30"));
    expect(e.phase).toBe("axion_maintenant");
  });
  it("régime inconnu : lu sans erreur, même chemin", () => {
    const e = etatRappel(ligne({ regime: "futur", appelJusquAt: T("12:00") }), C, T("10:00"));
    expect(e.phase).toBe("fenetre");
    expect(() => etatRappel(ligne({ regime: "futur" }), C, T("10:00"))).not.toThrow();
  });
  it("vide et garde_v3 : inchangés (fenêtre de la personne, appelPrisAt ignoré)", () => {
    const f = { fenetreRappelFinAt: T("12:00"), appelPrisAt: T("09:00") };
    for (const regime of [null, "", "garde_v3"]) {
      const e = etatRappel(ligne({ ...f, regime }), C, T("10:00"));
      expect(e).toMatchObject({ phase: "fenetre", finFenetre: T("12:00") });
    }
  });
});
