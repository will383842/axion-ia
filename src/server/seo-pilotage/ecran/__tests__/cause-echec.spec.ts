/** Défaut 531 : une tâche échouée dit sa cause, en une phrase fixe, sans jamais montrer l'erreur brute. */
import { describe, expect, it } from "vitest";

import { construireFeuxSante } from "../../lecture-unique/feux-sante";
import { construireAujourdhui, type EntreeAujourdhui } from "../aujourdhui";
import { passagesDepuisTravaux } from "../aujourdhui-lecture";
import { codeCauseEchec, PHRASES_CAUSE, phraseCause } from "../cause-echec";

const QUAND = Date.parse("2026-12-24T07:40:00Z");
const vue = (failedReason: string | undefined) =>
  construireAujourdhui({
    maintenant: "2026-12-25T07:00:00.000Z",
    source: { etat: "disponible", donneesJusquAu: "2026-12-22", explication: "" },
    changements: [],
    propositions: 0,
    majArticles: 0,
    taches: passagesDepuisTravaux([], [{ name: "inspection", finishedOn: QUAND, failedReason }]),
    indexation: null,
    depenses: [],
  } satisfies EntreeAujourdhui);

describe("cause d'une tâche échouée", () => {
  it.each([
    ["job started more than allowable limit", "interrompue"],
    ["job stalled more than allowable limit", "interrompue"],
    ["Can't reach database server at `db-interne:5432`", "base"],
    ["Timed out fetching a new connection from the connection pool.", "base"],
    ["Server has closed the connection.", "base"],
    ["\nInvalid `prisma.gscInspection.create()` invocation:\n\nvalue too long", "base_refus"],
    [
      'Reached the max retries per request limit (which is 3). Refer to "maxRetriesPerRequest"',
      "memoire",
    ],
    ["Connection is closed.", "memoire"],
    ["Quota exceeded for quota metric", "quota"],
    ["HTTP 429", "quota"],
    ["The operation was aborted due to timeout", "delai"],
    ["connect ECONNREFUSED 10.0.0.4:443", "reseau"],
    ["Cannot read properties of undefined (reading 'x')", "inconnue"],
    ["", "absente"],
    [undefined, "absente"],
  ] as const)("%s → %s", (brut, code) => {
    expect(codeCauseEchec(brut)).toBe(code);
  });

  it("la cause est écrite dans la liste des tâches, dans les problèmes et dans le feu Santé", () => {
    const v = vue("job started more than allowable limit");
    const attendu = PHRASES_CAUSE.interrompue;
    if (v.taches.etat !== "ok") throw new Error("tâches attendues");
    const ligne = v.taches.lignes.find((l) => l.cle === "inspection")!;
    expect(ligne).toMatchObject({ etat: "echec", phrase: `A échoué le 24/12 : ${attendu}.` });
    expect(v.problemes.find((p) => p.id === "echec-inspection")?.titre).toContain(attendu);
    const feux = construireFeuxSante(v, "2026-12-25T07:00:00.000Z");
    expect(feux.some((f) => f.constat.includes(attendu))).toBe(true);
  });

  it("un quota dépassé ne désigne pas Google : la règle vaut pour tous les services", () => {
    expect(phraseCause("quota")).toBe("le quota du service interrogé était atteint");
  });

  it("jamais de message brut, d'adresse interne ni de secret", () => {
    const brut =
      "connexion impossible postgresql://utilisateur:motdepasse@10.0.0.4:5432/base jeton=abc123";
    const texte = JSON.stringify(vue(brut));
    for (const interdit of ["postgresql", "motdepasse", "10.0.0.4", "abc123", "jeton="]) {
      expect(texte).not.toContain(interdit);
    }
    expect(texte).toContain(PHRASES_CAUSE.inconnue);
  });

  it("un motif qui n'est pas un code connu ne ressort jamais", () => {
    expect(phraseCause("toString")).toBe(PHRASES_CAUSE.absente);
    expect(phraseCause(null)).toBe(PHRASES_CAUSE.absente);
  });
});
