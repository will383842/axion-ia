/** L8 — feu Santé « Dépenses de l'équipe » : jamais vert sur une table absente. */
import { describe, expect, it } from "vitest";

import { assemblerJournalEquipe, type LigneEquipeBrute } from "../depenses";
import { construireFeuEquipe, texteAFaireEquipe } from "../feux-sante";
import { periodesDepenses } from "../periodes-paris";
import { lirePlafondsEquipe } from "../plafonds-equipe";

// Valeurs INVENTÉES pour les tests (aucun rapport avec les plafonds réels).
const PF = lirePlafondsEquipe({
  SEO_EQUIPE_PLAFOND_PASSAGE_USD: "12",
  SEO_EQUIPE_PLAFOND_JOUR_USD: "6",
  SEO_EQUIPE_PLAFOND_SEMAINE_USD: "25",
  SEO_EQUIPE_PLAFOND_MENSUEL_USD: "40",
});

const MAINT = new Date("2026-12-09T12:00:00Z");
const P = periodesDepenses(MAINT);
const ligne = (o: Partial<LigneEquipeBrute> = {}): LigneEquipeBrute => ({
  id: "x",
  compte: "A",
  mode: "secours",
  etat: "soldee",
  reserve: "250000",
  cout: "100000",
  coutDeclare: "100000",
  coutRecalcule: "100000",
  depassement: false,
  alerte: null,
  runId: "9001",
  reserveLe: "2026-12-02T08:00:00Z",
  soldeLe: "2026-12-02T09:00:00Z",
  ...o,
});
const feu = (l: LigneEquipeBrute[]) =>
  construireFeuEquipe(assemblerJournalEquipe(l, P, MAINT, PF), PF.mensuel);
const feuSansPlafond = (l: LigneEquipeBrute[]) => {
  const vide = lirePlafondsEquipe({});
  return construireFeuEquipe(assemblerJournalEquipe(l, P, MAINT, vide), vide.mensuel);
};

describe("construireFeuEquipe", () => {
  it("table absente (null) : indisponible, jamais vert", () => {
    expect(construireFeuEquipe(null).etat).toBe("indisponible");
  });
  it("journal lu, même en alerte : le pied ne dit pas « pas encore de relevé » ; illisible : aucun pied", () => {
    const enAlerte = feu([ligne({ reserve: "100000", cout: "150000", depassement: true })]);
    expect(enAlerte.etat).toBe("alerte");
    expect(enAlerte.pied).toBe("Relevé du mois en cours lu.");
    expect(construireFeuEquipe(null).pied).toBeUndefined();
  });
  it("aucune ligne : vert, dit « aucun passage payé »", () => {
    const f = feu([]);
    expect(f.etat).toBe("ok");
    expect(f.constat).toContain("Aucun passage payé");
  });
  it("sous 70 % du mois : vert", () => {
    expect(feu([ligne({ cout: "250000" })]).etat).toBe("ok"); // 62,5 %
  });
  it("70 % du mois : attention (limite exacte)", () => {
    expect(feu([ligne({ cout: "280000" })]).etat).toBe("attention"); // 70 %
    expect(feu([ligne({ cout: "279900" })]).etat).toBe("ok");
  });
  it("non soldée depuis plus de 3 h : attention ; moins de 3 h : pas de signal", () => {
    const vieille = ligne({
      etat: "reservee",
      cout: null,
      coutDeclare: null,
      coutRecalcule: null,
      soldeLe: null,
      reserve: "100000",
      reserveLe: "2026-12-09T08:00:00Z",
    });
    const f = feu([vieille]);
    expect(f.etat).toBe("attention");
    const recente = { ...vieille, reserveLe: "2026-12-09T10:30:00Z" };
    expect(feu([recente]).etat).toBe("ok");
  });
  it("dépassement : alerte", () => {
    expect(feu([ligne({ reserve: "100000", cout: "150000", depassement: true })]).etat).toBe(
      "alerte",
    );
  });
  it("plafond du mois atteint : alerte", () => {
    expect(feu([ligne({ cout: "400000" })]).etat).toBe("alerte");
  });
  it("plafond non renseigné : jamais d'alerte de plafond ni de pourcentage", () => {
    const f = feuSansPlafond([ligne({ cout: "9000000" })]);
    expect(f.etat).toBe("ok");
    expect(f.constat).toContain("plafond non renseigné");
    expect(f.constat).not.toContain("%");
  });
  it("plafond non renseigné : un dépassement de réservation reste une alerte", () => {
    expect(
      feuSansPlafond([ligne({ reserve: "100000", cout: "150000", depassement: true })]).etat,
    ).toBe("alerte");
  });
});

describe("plafonds jour et semaine : orange, jamais rouge", () => {
  it("jour atteint, rien en cours : attention", () => {
    const f = feu([ligne({ cout: "60000", reserveLe: "2026-12-09T08:00:00Z" })]);
    expect(f.etat).toBe("attention");
  });
  it("jour vidé par une réservation en cours : pas de rouge", () => {
    const f = feu([
      ligne({
        etat: "reservee",
        cout: null,
        soldeLe: null,
        reserve: "60000",
        reserveLe: "2026-12-09T11:30:00Z",
      }),
    ]);
    expect(f.etat).not.toBe("alerte");
  });
});

describe("texteAFaireEquipe", () => {
  it("un seul « À faire » : le run de la dépense non soldée (> 3 h)", () => {
    const j = assemblerJournalEquipe(
      [
        ligne({
          etat: "reservee",
          cout: null,
          soldeLe: null,
          reserveLe: "2026-12-09T07:00:00Z",
          runId: "777",
        }),
        ligne({
          id: "y",
          etat: "reservee",
          cout: null,
          soldeLe: null,
          reserveLe: "2026-12-09T06:00:00Z",
          runId: "778",
        }),
      ],
      P,
      MAINT,
    );
    expect(texteAFaireEquipe(j)).toBe("Une dépense n'a pas été soldée : vérifier le passage 778.");
  });
  it("rien à faire : null", () => {
    expect(texteAFaireEquipe(assemblerJournalEquipe([], P, MAINT))).toBeNull();
    expect(texteAFaireEquipe(null)).toBeNull();
  });
});
