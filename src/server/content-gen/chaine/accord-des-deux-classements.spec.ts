/**
 * C44 : `contrat-porte.ts` est la SEULE décision FOND / FORME d'un critère de la porte.
 * `fond-forme.ts` doit la suivre. Les listes sont importées, jamais recopiées. Chaque écart admis est
 * nommé avec sa raison, et le test rougit aussi quand une exception ne sert plus.
 */
import { describe, expect, it } from "vitest";
import { CRITERES_BLOQUANTS, codePourCritere, type CritereBloquant } from "./codes-refus";
import { CLASSE_CRITERE, CRITERES_FOND, CRITERES_FORME } from "./contrat-porte";
import { CODES_FOND, CODES_FORME } from "./fond-forme";

/** Écarts admis, chacun avec sa raison. */
const EXCEPTIONS: Readonly<Partial<Record<CritereBloquant, string>>> = {
  B09: "non branché : la porte ne rend jamais ce critère ; fond-forme reste prudent (FOND)",
  B16: "non branché : la porte ne rend jamais ce critère ; fond-forme reste prudent (FOND)",
};

/**
 * Hors comparaison : B17 est exclu du contrat (ni dans CRITERES_FOND ni dans CRITERES_FORME), qui le
 * traite comme un REPORT (le contenu attend, aucun refus). Il n'y a donc rien à comparer.
 */
const HORS_COMPARAISON: ReadonlyArray<CritereBloquant> = ["B17"];

const compares = CRITERES_BLOQUANTS.filter((id) => !HORS_COMPARAISON.includes(id));
const selonContrat = (id: CritereBloquant) => (CRITERES_FOND.includes(id) ? "fond" : "forme");
const selonFondForme = (id: CritereBloquant) =>
  CODES_FOND.has(id) ? "fond" : CODES_FORME.has(id) ? "forme" : "absent";

describe("accord entre contrat-porte.ts et fond-forme.ts", () => {
  it("chaque critère comparé est classé une fois et une seule par le contrat", () => {
    expect(compares.length).toBeGreaterThan(10);
    for (const id of compares)
      expect(
        [CRITERES_FOND.includes(id), CRITERES_FORME.includes(id)].filter(Boolean),
      ).toHaveLength(1);
  });

  it("B17 est bien un report, absent des deux listes du contrat", () => {
    expect(HORS_COMPARAISON).toEqual(["B17"]);
    expect(CLASSE_CRITERE.B17).toBe("report");
    expect(CRITERES_FOND).not.toContain("B17");
    expect(CRITERES_FORME).not.toContain("B17");
  });

  it("aucun critère classé différemment hors des exceptions nommées", () => {
    const ecarts = compares.filter(
      (id) => EXCEPTIONS[id] === undefined && selonContrat(id) !== selonFondForme(id),
    );
    expect(ecarts).toEqual([]);
  });

  it("aucune exception inutile, chacune avec sa raison", () => {
    for (const [id, raison] of Object.entries(EXCEPTIONS) as Array<[CritereBloquant, string]>) {
      expect(raison.length).toBeGreaterThan(20);
      expect(compares).toContain(id);
      expect(selonContrat(id), `${id} : exception devenue inutile`).not.toBe(selonFondForme(id));
    }
  });

  it("le code de refus par défaut de B06 et B07 suit son critère", () => {
    for (const id of ["B06", "B07"] as const)
      expect(selonFondForme(codePourCritere(id) as CritereBloquant)).toBe(selonContrat(id));
  });
});
