import { describe, expect, it } from "vitest";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { etatRappel, type ContexteRappel, type LigneRappel } from "@/lib/equipe/etat-rappel";

const paris = (local: string): Date => {
  const d = fromParisLocalInput(local);
  if (!d) throw new Error(`date invalide : ${local}`);
  return d;
};

const CONTEXTE: ContexteRappel = { emailNonRemis: false, prenom: "Camille" };

function ligne(sur: Partial<LigneRappel> = {}): LigneRappel {
  return {
    informe: "avec_coordonnees",
    creeAt: paris("2026-12-07T10:00"),
    transmiseAt: paris("2026-12-07T10:00"),
    fenetreRappelFinAt: paris("2026-12-07T14:00"),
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
    ...sur,
  };
}

const PENDANT = paris("2026-12-07T11:00");
const APRES = paris("2026-12-07T14:30");

describe("etatRappel : une ligne par règle (T-E1)", () => {
  it("1 · issue ≠ en_cours → termine (motif issue)", () => {
    const e = etatRappel(ligne({ issue: "devis" }), CONTEXTE, PENDANT);
    expect(e).toMatchObject({ phase: "termine", rang: 6, motifFin: "issue" });
  });

  it("1 · visio rattachée seule → termine (motif visio)", () => {
    const e = etatRappel(ligne({ calendlyEventId: "evt" }), CONTEXTE, PENDANT);
    expect(e).toMatchObject({ phase: "termine", motifFin: "visio" });
  });

  it("1 · relancesMotif visio → termine (motif visio)", () => {
    expect(etatRappel(ligne({ relancesMotif: "visio" }), CONTEXTE, PENDANT)).toMatchObject({
      phase: "termine",
      motifFin: "visio",
    });
  });

  it.each(["archivee", "opposition", "repondu_ailleurs"])(
    "1 · relancesMotif %s → termine (arret)",
    (m) => {
      expect(etatRappel(ligne({ relancesMotif: m }), CONTEXTE, PENDANT)).toMatchObject({
        phase: "termine",
        motifFin: "arret",
      });
    },
  );

  it("1 · relance2At posée ET rappel d'Axion-IA.com → termine (relances_finies)", () => {
    const e = etatRappel(
      ligne({
        relance2At: paris("2026-12-16T10:00"),
        rappelAxionAt: APRES,
        rappelAxionIssue: "pas_joint",
      }),
      CONTEXTE,
      paris("2026-12-17T10:00"),
    );
    expect(e).toMatchObject({ phase: "termine", motifFin: "relances_finies" });
  });

  it("1 · relance2At posée ET clic de la personne → termine", () => {
    const e = etatRappel(
      ligne({ relance2At: APRES, rappelPersonneAt: PENDANT }),
      CONTEXTE,
      paris("2026-12-17T10:00"),
    );
    expect(e.phase).toBe("termine");
  });

  it("1 · relance2At posée SANS rappel : pas terminé (tour d'Axion-IA.com)", () => {
    const e = etatRappel(ligne({ relance2At: APRES }), CONTEXTE, paris("2026-12-17T10:00"));
    expect(e.phase).not.toBe("termine");
  });

  it("2 · rappelAxionIssue joint → rappele par axion", () => {
    const e = etatRappel(
      ligne({ rappelAxionAt: PENDANT, rappelAxionIssue: "joint" }),
      CONTEXTE,
      PENDANT,
    );
    expect(e).toMatchObject({ phase: "rappele", rang: 5, rappelePar: "axion" });
  });

  it("2 · rappelPersonneAt posé → rappele par la personne", () => {
    const e = etatRappel(ligne({ rappelPersonneAt: PENDANT }), CONTEXTE, PENDANT);
    expect(e).toMatchObject({ phase: "rappele", rappelePar: "personne" });
  });

  it("2 · rappelPersonneAt ET échéance passée → rappele, pas alerte", () => {
    const e = etatRappel(ligne({ rappelPersonneAt: PENDANT }), CONTEXTE, paris("2026-12-08T12:00"));
    expect(e.phase).toBe("rappele");
  });

  it("3 · pas_joint → relance, sous-état j2_prevue", () => {
    const e = etatRappel(
      ligne({ rappelAxionAt: APRES, rappelAxionIssue: "pas_joint" }),
      CONTEXTE,
      APRES,
    );
    expect(e).toMatchObject({ phase: "relance", rang: 4, sousEtat: "j2_prevue" });
  });

  it("3 · pas_joint + relance1At → j2_envoyee ; + relance2At → termine (relances_finies)", () => {
    const base = { rappelAxionAt: APRES, rappelAxionIssue: "pas_joint" as const };
    const maintenant = paris("2026-12-17T10:00");
    expect(etatRappel(ligne({ ...base, relance1At: APRES }), CONTEXTE, maintenant).sousEtat).toBe(
      "j2_envoyee",
    );
    expect(
      etatRappel(ligne({ ...base, relance1At: APRES, relance2At: APRES }), CONTEXTE, maintenant)
        .phase,
    ).toBe("termine");
  });

  it("4 · fenêtre ouverte → fenetre, avec le reste en minutes ouvrées", () => {
    const e = etatRappel(ligne(), CONTEXTE, PENDANT);
    expect(e).toMatchObject({
      phase: "fenetre",
      rang: 3,
      debutTour: null,
      minutesOuvreesRestantes: 180,
      minutesOuvreesTourAxion: null,
      finFenetre: ligne().fenetreRappelFinAt,
    });
  });

  it("5 · tour d'Axion-IA.com depuis 2 h ouvrées → alerte", () => {
    const e = etatRappel(ligne(), CONTEXTE, paris("2026-12-07T16:00"));
    expect(e).toMatchObject({ phase: "alerte", rang: 1, minutesOuvreesTourAxion: 120 });
  });

  it("6 · tour d'Axion-IA.com depuis moins de 2 h → axion_maintenant", () => {
    const e = etatRappel(ligne(), CONTEXTE, paris("2026-12-07T15:00"));
    expect(e).toMatchObject({ phase: "axion_maintenant", rang: 2, minutesOuvreesTourAxion: 60 });
  });
});

describe("etatRappel : cas particuliers", () => {
  it("T-E2 : échéance passée, repriseAt vide → axion_maintenant, début = fin de fenêtre", () => {
    const l = ligne();
    const e = etatRappel(l, CONTEXTE, APRES);
    expect(e.phase).toBe("axion_maintenant");
    expect(e.debutTour).toEqual(l.fenetreRappelFinAt);
  });

  it("repriseAt posé pendant la fenêtre (Will reprend la main) → axion_maintenant, début = repriseAt", () => {
    const reprise = paris("2026-12-07T11:30");
    const e = etatRappel(
      ligne({ repriseAt: reprise, repriseMotif: "will" }),
      CONTEXTE,
      paris("2026-12-07T12:00"),
    );
    expect(e.phase).toBe("axion_maintenant");
    expect(e.debutTour).toEqual(reprise);
    expect(e.minutesOuvreesTourAxion).toBe(30);
  });

  it("T-E3 : e-mail #7 non remis pendant la fenêtre → axion_maintenant", () => {
    const e = etatRappel(ligne(), { ...CONTEXTE, emailNonRemis: true }, PENDANT);
    expect(e.phase).toBe("axion_maintenant");
  });

  it("T-E4 : sans fenêtre, reçue lundi 18 h 30 → axion_maintenant à mardi 10 h 29, alerte à 10 h 30", () => {
    const l = ligne({
      creeAt: paris("2026-12-07T18:30"),
      transmiseAt: null,
      fenetreRappelFinAt: null,
    });
    expect(etatRappel(l, CONTEXTE, paris("2026-12-08T10:29")).phase).toBe("axion_maintenant");
    expect(etatRappel(l, CONTEXTE, paris("2026-12-08T10:30")).phase).toBe("alerte");
  });

  it("T-E5 : minutesOuvreesTourAxion = 0 au début du tour, 125 à la fin + 2 h 05", () => {
    const l = ligne();
    const fin = l.fenetreRappelFinAt as Date;
    expect(etatRappel(l, CONTEXTE, fin).minutesOuvreesTourAxion).toBe(0);
    expect(etatRappel(l, CONTEXTE, paris("2026-12-07T16:05")).minutesOuvreesTourAxion).toBe(125);
  });

  it("l'instant exact de l'échéance est déjà le tour d'Axion-IA.com", () => {
    const l = ligne();
    expect(etatRappel(l, CONTEXTE, l.fenetreRappelFinAt as Date).phase).toBe("axion_maintenant");
  });

  it("la fonction ne modifie pas la ligne", () => {
    const l = ligne();
    const copie = JSON.stringify(l);
    etatRappel(l, CONTEXTE, APRES);
    expect(JSON.stringify(l)).toBe(copie);
  });
});
