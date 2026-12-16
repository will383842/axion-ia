// Périodes composées par les listes : chaque combinaison est acceptée par le validateur SERVEUR existant
// (champ `etape_N_periode` du schéma v2 : 1 à 30 caractères, sans balise, sans caractère de contrôle).
import { describe, expect, it } from "vitest";

import { schemaReponse } from "@/lib/equipe/donnees/questionnaires";

import { composerPeriode, finAvantDebut, lirePeriode, type PeriodeSaisie } from "./periode";

const champ = schemaReponse("apporteur", "v2").shape.categorie.shape["etape_1_periode"]!;
const base: PeriodeSaisie = {
  debutMois: 0,
  debutAnnee: 0,
  finMois: 0,
  finAnnee: 0,
  enCours: false,
};

describe("période guidée", () => {
  it("formats attendus : exemple « 2009 – 2024 » et « depuis »", () => {
    expect(composerPeriode({ ...base, debutAnnee: 2009, finAnnee: 2024 })).toBe("2009 – 2024");
    expect(composerPeriode({ ...base, debutAnnee: 2015, enCours: true })).toBe("depuis 2015");
    expect(composerPeriode({ ...base, debutMois: 3, debutAnnee: 2015, enCours: true })).toBe(
      "depuis mars 2015",
    );
    expect(
      composerPeriode({ ...base, debutMois: 3, debutAnnee: 2009, finMois: 6, finAnnee: 2024 }),
    ).toBe("mars 2009 – juin 2024");
    expect(composerPeriode({ ...base, debutAnnee: 2015 })).toBe("2015");
  });

  it("sans année de début, ou fin avant début : rien n'est envoyé", () => {
    expect(composerPeriode({ ...base, debutMois: 3 })).toBe("");
    expect(composerPeriode({ ...base, debutAnnee: 2020, finAnnee: 2019 })).toBe("");
    expect(
      finAvantDebut({ ...base, debutMois: 6, debutAnnee: 2020, finMois: 2, finAnnee: 2020 }),
    ).toBe(true);
    expect(
      finAvantDebut({ ...base, debutMois: 6, debutAnnee: 2020, finMois: 0, finAnnee: 2020 }),
    ).toBe(false);
  });

  it("chaque combinaison (mois facultatif × année × fin / en cours) est acceptée par le validateur serveur", () => {
    let n = 0;
    for (const debutMois of [0, ...Array.from({ length: 12 }, (_, i) => i + 1)])
      for (const debutAnnee of [1960, 2009, 2026])
        for (const finMois of [0, ...Array.from({ length: 12 }, (_, i) => i + 1)])
          for (const finAnnee of [0, 1960, 2009, 2026]) {
            for (const enCours of [false, true]) {
              const p = { debutMois, debutAnnee, finMois, finAnnee, enCours };
              const chaine = composerPeriode(p);
              if (chaine === "") continue;
              n += 1;
              const r = champ.safeParse(chaine);
              expect(r.success, chaine).toBe(true);
              expect(chaine.length).toBeLessThanOrEqual(30);
            }
          }
    expect(n).toBeGreaterThan(500);
  });

  it("relit ce qu'elle a composé, et garde le texte libre en secours", () => {
    for (const p of [
      { ...base, debutMois: 9, debutAnnee: 2009, finMois: 12, finAnnee: 2024 },
      { ...base, debutAnnee: 2009, finAnnee: 2024 },
      { ...base, debutMois: 3, debutAnnee: 2015, enCours: true },
      { ...base, debutAnnee: 2015 },
    ]) {
      expect(lirePeriode(composerPeriode(p))).toEqual(p);
    }
    expect(lirePeriode("2010-2015")).toMatchObject({ debutAnnee: 2010, finAnnee: 2015 });
    expect(lirePeriode("Longtemps")).toBeNull();
    expect(lirePeriode("de 2010 à 2015")).toBeNull();
  });
});
