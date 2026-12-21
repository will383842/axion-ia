import { describe, expect, it } from "vitest";
import { calculerStatsBoucle } from "../stats-boucle-qualite";

const t = (h: number) => new Date(Date.UTC(2026, 11, 15, h));

describe("calculerStatsBoucle", () => {
  it("agrège passes, corrigés, sous le seuil, moyennes et passages", () => {
    const s = calculerStatsBoucle({
      lignes: [
        { jobId: "a", horodatage: t(2), metadata: { previous_score: 50 } },
        { jobId: "a", horodatage: t(1), metadata: { previous_score: 40 } },
        { jobId: "b", horodatage: t(3), metadata: { previous_score: 70 } },
        { jobId: "c", horodatage: t(4), metadata: { previous_score: 65, judge_skipped: true } },
        { jobId: "d", horodatage: t(4), metadata: null },
      ],
      jobs: [
        { id: "a", qualityScore: 90, qualityImprovementAttempts: 2 },
        { id: "b", qualityScore: 60, qualityImprovementAttempts: 1 },
        { id: "c", qualityScore: 99, qualityImprovementAttempts: 1 },
      ],
      seuilMin: 75,
      cible: 85,
      coutMoisUsd: 4,
    });
    // « d » n'a pas de note avant (ligne sans previous_score) ; une ligne « juge ignoré » réaliste
    // (previous_score + judge_skipped) compte comme un passage.
    expect(s.passes).toBe(3);
    expect(s.corriges).toEqual({ etat: "ok", valeur: 2 });
    expect(s.sousSeuil).toEqual({ etat: "ok", valeur: 1 });
    expect(s.scoreMoyenAvant).toEqual({ etat: "ok", valeur: 58.3 });
    expect(s.scoreMoyenApres).toEqual({ etat: "ok", valeur: 83 });
    expect(s.passagesUtilises).toBe(4);
  });

  it("dit « non disponible » avec la raison, jamais 0 inventé", () => {
    const s = calculerStatsBoucle({
      lignes: [],
      jobs: [],
      seuilMin: 75,
      cible: 85,
      coutMoisUsd: null,
    });
    expect(s.passes).toBe(0);
    for (const m of [s.corriges, s.sousSeuil, s.scoreMoyenAvant, s.scoreMoyenApres, s.cout]) {
      expect(m.etat).toBe("indisponible");
    }
  });

  it("le coût sur 7 jours est toujours non disponible (cumul mensuel seulement)", () => {
    const s = calculerStatsBoucle({
      lignes: [{ jobId: "a", horodatage: t(1), metadata: { previous_score: 50 } }],
      jobs: [{ id: "a", qualityScore: null, qualityImprovementAttempts: 1 }],
      seuilMin: 75,
      cible: 85,
      coutMoisUsd: 12,
    });
    expect(s.cout).toMatchObject({ etat: "indisponible" });
    expect(s.corriges).toMatchObject({ etat: "indisponible" });
  });

  it("passes = articles retrouvés : une ligne dont l'article a disparu n'est pas comptée", () => {
    const s = calculerStatsBoucle({
      lignes: [
        { jobId: "a", horodatage: t(1), metadata: { previous_score: 50 } },
        { jobId: "supprime", horodatage: t(2), metadata: { previous_score: 50 } },
      ],
      jobs: [{ id: "a", qualityScore: 80, qualityImprovementAttempts: 1 }],
      seuilMin: 75,
      cible: 85,
      coutMoisUsd: null,
    });
    expect(s.passes).toBe(1);
  });
});
