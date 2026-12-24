/**
 * L'avenant n° 3 ne change ni montants ni attributions : mêmes grilles, même audit, même règle et même mode de
 * validation avant et après son enregistrement. (La bascule du passage quotidien est vérifiée dans
 * `__tests__/bascule-ancienne-regle-vers-rendez-vous.spec.ts`.)
 */
import { describe, expect, it } from "vitest";

import { auditerJourneeIaGrilleV2 } from "../../audit-journee-ia-v2";
import {
  dateEffetAvenant,
  modeDeValidation,
  regleDe,
  sansAvenantGarantie,
} from "../../regle-attribution";
import { grilleDeLaCommande } from "../../regles";

const enregistre = (versionCible: string, jour: string) => ({
  statut: "enregistre",
  versionCible,
  enregistreAt: new Date(`${jour}T09:00:00Z`),
});
const n3 = enregistre("2.12", "2027-03-01");
const APRES = new Date("2027-04-01T10:00:00Z");

const PARCOURS = [
  ["2.11 → n° 3", "2.11", []],
  [
    "2.6 → n° 1 → n° 2 → n° 3",
    "2.6",
    [enregistre("2.8", "2026-11-05"), enregistre("2.11", "2027-01-05")],
  ],
] as const;

describe.each(PARCOURS)("%s", (_nom, signee, avant) => {
  const signature = { version: signee };
  const apres = [...avant, n3];

  it("grille et audit identiques, avant comme après le n° 3", () => {
    for (const jour of ["2026-10-01", "2026-12-01", "2027-02-01", "2027-04-01"]) {
      const d = new Date(`${jour}T10:00:00Z`);
      const g = (avenants: readonly unknown[]) =>
        grilleDeLaCommande({
          signature,
          declareeAt: d,
          commandeSigneeAt: d,
          avenant28EffetAt: dateEffetAvenant(avenants),
        });
      expect(g(apres), jour).toBe(g(avant));
      const audit = (avenant: readonly unknown[]) =>
        auditerJourneeIaGrilleV2([
          {
            id: "c",
            statut: "due",
            montantCents: 50_000,
            autofactureNumero: null,
            palier: "journee-ia",
            parrainage: false,
            creeAt: d,
            presentation: { recueAt: d },
            apporteur: { signatureApporteur: signature, avenant },
          },
        ]);
      expect(audit(apres), jour).toEqual(audit(avant));
    }
  });

  it("regleDe : « reservation » avant et après", () => {
    const o = { reservationSuffit: true };
    expect(regleDe(signature, true, avant, APRES, o)).toBe("reservation");
    expect(regleDe(signature, true, apres, APRES, o)).toBe("reservation");
  });

  it("modeDeValidation : « reservation » avant et après", () => {
    const e = { regleLigne: "rendez_vous", signature, prisAt: APRES, reservationSuffit: true };
    expect(modeDeValidation({ ...e, avenant: avant })).toBe("reservation");
    expect(modeDeValidation({ ...e, avenant: apres })).toBe("reservation");
  });

  it("la lecture des règles ignore le n° 3", () => {
    expect(sansAvenantGarantie(apres)).toEqual([...avant]);
  });
});
