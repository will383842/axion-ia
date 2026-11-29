// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  DRAPEAU_COHORTES,
  DRAPEAU_PORTE_QUALITE,
  SEMAINES_RECALCULEES,
  ajouterJours,
  bornesSemaine,
  calculerImpressions,
  calculerIndexations,
  cohortesActives,
  compterDerogations,
  construireInstantane,
  construireVueCohortes,
  fenetreImpressionsCohorte,
  lireCohorte,
  lundiDeSemaine,
  moyenneNotes,
  semainesARecalculer,
  type ContenuCohorte,
  type InspectionCohorte,
  type JourGscCohorte,
} from "../cohortes";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const contenu = (chemin: string, publieLe: string): ContenuCohorte => ({
  chemin,
  publieLe: d(publieLe),
});
const inspection = (
  chemin: string,
  inspecteLe: string,
  verdict: string | null,
): InspectionCohorte => ({ chemin, inspecteLe: d(inspecteLe), verdict });

describe("interrupteur", () => {
  it("éteint par défaut : seul CONTENT_PORTE_COHORTES « true » exact allume", () => {
    expect(DRAPEAU_COHORTES).toBe("CONTENT_PORTE_COHORTES");
    expect(DRAPEAU_PORTE_QUALITE).toBe("CONTENT_PORTE_QUALITE");
    expect(cohortesActives({})).toBe(false);
    for (const v of ["1", "TRUE", "true ", "True"]) {
      expect(cohortesActives({ [DRAPEAU_COHORTES]: v })).toBe(false);
      expect(cohortesActives({ [DRAPEAU_PORTE_QUALITE]: v })).toBe(false);
    }
    expect(cohortesActives({ [DRAPEAU_COHORTES]: "true" })).toBe(true);
    // L'interrupteur maître de la porte (Q10) n'allume PAS les cohortes.
    expect(cohortesActives({ [DRAPEAU_PORTE_QUALITE]: "true" })).toBe(false);
  });
});

describe("semaines", () => {
  it("le lundi délimite la semaine UTC, dimanche compris", () => {
    expect(lundiDeSemaine(d("2026-11-30"))).toEqual(d("2026-11-30"));
    expect(lundiDeSemaine(d("2026-12-02"))).toEqual(d("2026-11-30"));
    expect(lundiDeSemaine(d("2026-12-06"))).toEqual(d("2026-11-30"));
  });
  it("les bornes sont lundi inclus → lundi suivant exclu", () => {
    expect(bornesSemaine(d("2026-12-02"))).toEqual({
      debut: d("2026-11-30"),
      finExclue: d("2026-12-07"),
    });
  });
  it("on recalcule des semaines COMPLÈTES, de la plus ancienne à la plus récente", () => {
    const semaines = semainesARecalculer(d("2026-11-30"));
    expect(semaines).toHaveLength(SEMAINES_RECALCULEES);
    expect(semaines[0]).toEqual(ajouterJours(d("2026-11-30"), -7 * SEMAINES_RECALCULEES));
    expect(semaines[semaines.length - 1]).toEqual(d("2026-11-23"));
    // La semaine en cours (lundi 30) n'est jamais incluse.
    expect(semaines).not.toContainEqual(d("2026-11-30"));
  });
});

describe("indexation à J7 / J14 / J28", () => {
  const c = contenu("/fr/blog/a", "2026-11-02");

  it("un PASS au plus tard à l'échéance compte à tous les horizons atteints", () => {
    const r = calculerIndexations(
      [c],
      [inspection("/fr/blog/a", "2026-11-09", "PASS")],
      d("2026-12-02"),
    );
    expect(r).toEqual({ j7: 1, j14: 1, j28: 1 });
  });

  it("aucune inspection : indisponible, jamais zéro", () => {
    expect(calculerIndexations([c], [], d("2026-12-02"))).toEqual({
      j7: null,
      j14: null,
      j28: null,
    });
  });

  it("un NON proche de l'échéance affirme « non indexé » ; un horizon non atteint reste null", () => {
    const r = calculerIndexations(
      [c],
      [inspection("/fr/blog/a", "2026-11-09", "NEUTRAL")],
      d("2026-11-10"),
    );
    expect(r).toEqual({ j7: 0, j14: null, j28: null });
  });

  it("un NON trop ancien n'affirme rien (null)", () => {
    const r = calculerIndexations(
      [c],
      [inspection("/fr/blog/a", "2026-11-03", "NEUTRAL")],
      d("2026-11-09"),
    );
    expect(r.j7).toBeNull();
  });

  it("une inspection postérieure à la tolérance ne parle pas pour l'échéance", () => {
    const r = calculerIndexations(
      [c],
      [inspection("/fr/blog/a", "2026-11-14", "PASS")],
      d("2026-12-02"),
    );
    expect(r.j7).toBeNull();
  });

  it("un seul contenu non concluant rend l'horizon entier indisponible", () => {
    const r = calculerIndexations(
      [c, contenu("/fr/blog/b", "2026-11-02")],
      [inspection("/fr/blog/a", "2026-11-09", "PASS")],
      d("2026-12-02"),
    );
    expect(r).toEqual({ j7: null, j14: null, j28: null });
  });

  it("une cohorte vide vaut zéro (zéro réel)", () => {
    expect(calculerIndexations([], [], d("2026-12-02"))).toEqual({ j7: 0, j14: 0, j28: 0 });
  });
});

describe("impressions des 28 premiers jours", () => {
  const c = contenu("/fr/blog/a", "2026-11-02");
  const jour = (chemin: string, date: string, impressions: number): JourGscCohorte => ({
    chemin,
    date: d(date),
    impressions,
  });

  it("fenêtre incomplète : indisponible, jamais un total partiel", () => {
    expect(calculerImpressions([c], [jour("/fr/blog/a", "2026-11-03", 10)], false)).toBeNull();
  });

  it("fenêtre complète : somme les 28 premiers jours du contenu seulement", () => {
    const jours = [
      jour("/fr/blog/a", "2026-11-02", 10),
      jour("/fr/blog/a", "2026-11-29", 5), // J+27, inclus
      jour("/fr/blog/a", "2026-11-30", 99), // J+28, exclu
      jour("/fr/blog/a", "2026-11-01", 99), // avant publication, exclu
      jour("/fr/blog/b", "2026-11-03", 99), // autre contenu, exclu
    ];
    expect(calculerImpressions([c], jours, true)).toBe(15);
  });

  it("fenêtre complète sans aucune ligne = 0 (zéro réel)", () => {
    expect(calculerImpressions([c], [], true)).toBe(0);
  });

  it("la fenêtre commune couvre les 28 jours de chaque contenu", () => {
    const fenetre = fenetreImpressionsCohorte([c, contenu("/fr/blog/b", "2026-11-08")]);
    expect(fenetre).toEqual({ debut: d("2026-11-02"), finExclue: d("2026-12-06") });
    expect(fenetreImpressionsCohorte([])).toBeNull();
  });
});

describe("notes et dérogations", () => {
  it("moyenne à une décimale ; aucune note = indisponible, jamais 0", () => {
    expect(moyenneNotes([90, 85])).toBe(87.5);
    expect(moyenneNotes([90, 86, 91])).toBe(89);
    expect(moyenneNotes([])).toBeNull();
    expect(moyenneNotes([null, null])).toBeNull();
  });

  it("table illisible ou aucun verdict : dérogations indisponibles, jamais 0", () => {
    expect(compterDerogations(null)).toBeNull();
    expect(compterDerogations([])).toBeNull();
    expect(
      compterDerogations([
        { note: 90, decidePar: "will" },
        { note: 80, decidePar: "  " },
        { note: null, decidePar: null },
      ]),
    ).toBe(1);
  });
});

describe("instantané", () => {
  const base = {
    semaine: d("2026-11-02"),
    maintenant: d("2026-12-02"),
    contenus: [contenu("/fr/blog/a", "2026-11-02")],
  };

  it("source absent : la mesure reste null, jamais 0", () => {
    const i = construireInstantane({
      ...base,
      inspections: null,
      joursGsc: null,
      fenetreGscComplete: false,
      verdicts: null,
    });
    expect(i).toMatchObject({
      publies: 1,
      indexes7j: null,
      indexes14j: null,
      indexes28j: null,
      impressions: null,
      noteMoyenne: null,
      derogations: null,
    });
    expect(i.semaine).toEqual(d("2026-11-02"));
  });

  it("une cohorte sans contenu vaut des zéros réels pour les mesures disponibles", () => {
    const i = construireInstantane({
      ...base,
      contenus: [],
      inspections: [],
      joursGsc: [],
      fenetreGscComplete: true,
      verdicts: [],
    });
    expect(i).toMatchObject({
      publies: 0,
      indexes7j: 0,
      indexes14j: 0,
      indexes28j: 0,
      impressions: 0,
      noteMoyenne: null,
      // Aucun contenu jugé : les dérogations sont indisponibles, pas un zéro trompeur.
      derogations: null,
    });
  });

  it("aucun contenu de la cohorte n'a de verdict : dérogations indisponibles", () => {
    const i = construireInstantane({
      ...base,
      inspections: [],
      joursGsc: [],
      fenetreGscComplete: true,
      verdicts: [],
    });
    expect(i.publies).toBe(1);
    expect(i.noteMoyenne).toBeNull();
    expect(i.derogations).toBeNull();
  });

  it("relit une ligne de la table sans recalcul et sans transformer null en 0", () => {
    const lue = lireCohorte({
      id: "c1",
      semaine: d("2026-11-02"),
      publies: 3,
      indexes7j: null,
      indexes14j: 2,
      indexes28j: null,
      impressions: 0,
      noteMoyenne: null,
      derogations: null,
      versionPorte: "v",
    });
    expect(lue).toMatchObject({
      publies: 3,
      indexes7j: null,
      indexes14j: 2,
      impressions: 0,
      noteMoyenne: null,
      derogations: null,
    });
    const vue = construireVueCohortes({ etat: "ok", valeur: [lue] });
    expect(vue.lignes.etat).toBe("ok");
    expect(construireVueCohortes({ etat: "indisponible", raison: "x" }).lignes).toEqual({
      etat: "indisponible",
      raison: "x",
    });
  });
});
