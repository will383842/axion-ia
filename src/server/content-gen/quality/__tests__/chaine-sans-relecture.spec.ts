import { describe, expect, it } from "vitest";
import { relectureChaineExigee } from "../chaine-sans-relecture";

const propre = { chaine: { issue: "a_relire", relectureObligatoire: true, sansReserve: true } };
const allume = { publicationAutoChaine: true };

describe("titres 2027 de la nouvelle chaîne : relecture ou non", () => {
  it("réglage éteint, absent ou mal écrit : tout reste à relire", () => {
    for (const p of [undefined, null, {}, [], "x", { publicationAutoChaine: false }]) {
      expect(relectureChaineExigee(propre, p)).toBe(true);
    }
    for (const v of ["true", 1, null]) {
      expect(relectureChaineExigee(propre, { publicationAutoChaine: v })).toBe(true);
    }
  });
  it("allumé : seul l'article sans réserve passe", () => {
    expect(relectureChaineExigee(propre, allume)).toBe(false);
  });
  it("allumé : défaut de fond, doute noté, contrôle non évalué ou ancien article restent à relire", () => {
    const chaines: unknown[] = [
      { issue: "a_relire", relectureObligatoire: true },
      { issue: "a_relire" },
      { issue: "a_relire", sansReserve: "true" },
      { issue: "abandonne", relectureObligatoire: true, sansReserve: true },
      { issue: "a_relire", sansReserve: true, corrections: [{ nature: "doute" }] },
      { issue: "a_relire", sansReserve: true, corrections: "x" },
      null,
      [],
    ];
    for (const chaine of chaines) expect(relectureChaineExigee({ chaine }, allume)).toBe(true);
  });
  it("article qui ne vient pas de la chaîne : jamais concerné", () => {
    expect(relectureChaineExigee({ title: "x" }, {})).toBe(false);
    expect(relectureChaineExigee({ title: "x" }, allume)).toBe(false);
  });
});
