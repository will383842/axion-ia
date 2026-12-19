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

const A = (p: Partial<LigneRappel> = {}) => ligne({ regime: "appel_v4", creeAt: T("09:50"), ...p });
const ph = (l: LigneRappel, now = T("10:00"), c = C) => etatRappel(l, c, now);

describe("etatRappel : régime appel, ordre de décision", () => {
  it("1. fin l'emporte sur tout", () => {
    expect(ph(A({ issue: "devis", appelEtat: "option", appelJusquAt: T("12:00") })).phase).toBe(
      "termine",
    );
    expect(ph(A({ calendlyEventId: "ev" })).phase).toBe("termine");
  });
  it("2. contact de la personne ou joint par l'équipe → rappelé", () => {
    expect(ph(A({ rappelPersonneAt: T("09:30") }))).toMatchObject({
      phase: "rappele",
      rappelePar: "personne",
    });
    expect(ph(A({ rappelAxionIssue: "joint" }))).toMatchObject({
      phase: "rappele",
      rappelePar: "axion",
    });
    // contact avant même une reprise ou une option ouverte
    expect(
      ph(
        A({
          rappelPersonneAt: T("09:30"),
          repriseAt: T("09:00"),
          appelEtat: "option",
          appelJusquAt: T("12:00"),
        }),
      ).phase,
    ).toBe("rappele");
  });
  it("3. pas joint → relance, avant la reprise et l'option", () => {
    expect(
      ph(
        A({
          rappelAxionIssue: "pas_joint",
          repriseAt: T("09:00"),
          appelEtat: "option",
          appelJusquAt: T("12:00"),
        }),
      ),
    ).toMatchObject({ phase: "relance", sousEtat: "j2_prevue" });
  });
  it("DÉFAUT 1 : « Je prends » (appelPrisAt) seul n'est PAS un contact → à l'équipe", () => {
    const e = ph(A({ appelPrisAt: T("09:00"), appelJusquAt: T("09:30") }));
    expect(e.phase).toBe("axion_maintenant");
    expect(e.debutTour).toEqual(T("09:30"));
    // même sans fin d'option
    expect(ph(A({ appelPrisAt: T("09:00") })).phase).toBe("axion_maintenant");
  });
  it("4. reprise → à l'équipe, début = repriseAt, même option ouverte", () => {
    const e = ph(
      A({
        repriseAt: T("09:00"),
        appelEtat: "option",
        appelJusquAt: T("12:00"),
        gardeJusquAt: T("13:00"),
      }),
    );
    expect(e).toMatchObject({ phase: "axion_maintenant", rang: 2, debutTour: T("09:00") });
  });
  it.each(["option", "essai"])("5. %s en cours → fenêtre jusqu'à appelJusquAt", (appelEtat) => {
    const e = ph(A({ appelEtat, appelJusquAt: T("12:00"), gardeJusquAt: T("15:00") }));
    expect(e).toMatchObject({ phase: "fenetre", rang: 3, finFenetre: T("12:00") });
  });
  it("5. borne exacte : à l'heure pile = échu ; une minute avant = fenêtre", () => {
    const l = A({ appelEtat: "option", appelJusquAt: T("12:00") });
    expect(ph(l, T("12:00")).phase).toBe("axion_maintenant");
    expect(ph(l, T("12:00")).debutTour).toEqual(T("12:00"));
    expect(ph(l, T("11:59")).phase).toBe("fenetre");
  });
  it("5. option sans fin, ou valeur d'état inconnue → pas de fenêtre", () => {
    expect(ph(A({ appelEtat: "option" })).phase).toBe("axion_maintenant");
    expect(ph(A({ appelEtat: "termine", appelJusquAt: T("12:00") })).phase).toBe(
      "axion_maintenant",
    );
  });
  it("6. offre ouverte (appelEtat vide), e-mail remis → fenêtre jusqu'à gardeJusquAt", () => {
    for (const appelEtat of [null, ""]) {
      expect(ph(A({ appelEtat, gardeJusquAt: T("14:00") }))).toMatchObject({
        phase: "fenetre",
        finFenetre: T("14:00"),
      });
    }
  });
  it("6. DÉFAUT 2 : offre ouverte et NON prise ne s'affiche plus « à rappeler maintenant » mais e-mail non remis → équipe", () => {
    const e = ph(A({ gardeJusquAt: T("14:00") }), T("10:00"), { ...C, emailNonRemis: true });
    expect(e).toMatchObject({ phase: "axion_maintenant", debutTour: T("14:00") });
  });
  it("6. borne exacte de l'offre", () => {
    const l = A({ gardeJusquAt: T("14:00") });
    expect(ph(l, T("14:00")).phase).toBe("axion_maintenant");
    expect(ph(l, T("13:59")).phase).toBe("fenetre");
  });
  it("6 ne s'applique pas si appelEtat est posé (valeurs contradictoires)", () => {
    expect(
      ph(A({ appelEtat: "option", appelJusquAt: T("09:00"), gardeJusquAt: T("14:00") })),
    ).toMatchObject({ phase: "axion_maintenant", debutTour: T("09:00") });
  });
  it("7. début du tour : repriseAt ?? appelJusquAt ?? gardeJusquAt ?? creeAt", () => {
    expect(
      ph(A({ repriseAt: T("08:30"), appelJusquAt: T("09:00"), gardeJusquAt: T("09:15") }))
        .debutTour,
    ).toEqual(T("08:30"));
    expect(
      ph(A({ appelEtat: "option", appelJusquAt: T("09:00"), gardeJusquAt: T("09:15") })).debutTour,
    ).toEqual(T("09:00"));
    expect(ph(A({ gardeJusquAt: T("09:15"), appelEtat: "termine" })).debutTour).toEqual(T("09:15"));
    expect(ph(A({})).debutTour).toEqual(T("09:50"));
  });
  it("7. alerte quand le tour dépasse le seuil", () => {
    expect(
      ph(A({ appelEtat: "option", appelJusquAt: T("08:30") }), new Date("2026-12-17T15:00:00Z")),
    ).toMatchObject({ phase: "alerte", rang: 1 });
  });
});

describe("etatRappel : régime INCONNU et régimes inchangés", () => {
  const futur = (p: Partial<LigneRappel> = {}) =>
    ligne({ regime: "futur", creeAt: T("09:50"), ...p });
  it("jamais « fenêtre » : option, essai ou offre ouverte → à l'équipe", () => {
    expect(ph(futur({ appelEtat: "option", appelJusquAt: T("12:00") })).phase).toBe(
      "axion_maintenant",
    );
    expect(ph(futur({ appelEtat: "essai", appelJusquAt: T("12:00") })).phase).toBe(
      "axion_maintenant",
    );
    expect(ph(futur({ gardeJusquAt: T("14:00") })).phase).toBe("axion_maintenant");
    expect(ph(futur({ fenetreRappelFinAt: T("14:00") })).phase).toBe("axion_maintenant");
  });
  it("lit 1, 2, 3 d'abord", () => {
    expect(ph(futur({ issue: "devis" })).phase).toBe("termine");
    expect(ph(futur({ rappelPersonneAt: T("09:00") })).phase).toBe("rappele");
    expect(ph(futur({ rappelAxionIssue: "pas_joint" })).phase).toBe("relance");
    expect(() => ph(futur())).not.toThrow();
  });
  it("vide et garde_v3 : inchangés (fenêtre de la personne, nouveaux champs ignorés)", () => {
    const f = {
      fenetreRappelFinAt: T("12:00"),
      appelPrisAt: T("09:00"),
      appelEtat: "option",
      appelJusquAt: T("11:00"),
      gardeJusquAt: T("13:00"),
    };
    for (const regime of [null, "", "garde_v3"]) {
      expect(ph(ligne({ ...f, regime }))).toMatchObject({
        phase: "fenetre",
        finFenetre: T("12:00"),
      });
    }
    expect(ph(ligne({ regime: "garde_v3", fenetreRappelFinAt: T("09:00") })).debutTour).toEqual(
      T("09:00"),
    );
  });
});
