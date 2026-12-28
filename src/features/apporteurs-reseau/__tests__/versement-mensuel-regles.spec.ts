import { describe, expect, it } from "vitest";

import { estJourCivilOuvre, joursRestants, ajouterJours } from "@/lib/jours-ouvres";

import { echeancePaiement } from "../autofacture-donnees";
import {
  classer,
  dateLimite,
  fenetreDeVersement,
  moisDuPaiement,
  moisSuivant,
  signalerEcheance,
} from "../versement-mensuel-regles";

const jour = (j: string) => new Date(`${j}T12:00:00Z`);

describe("versement mensuel : dates de 2027", () => {
  // mois payé, premier et dernier jour ouvré de versement, date limite, dernier jour ouvré avant elle
  it.each([
    ["2027-01", "2027-02-01", "2027-02-08", "2027-02-10", "2027-02-10"],
    ["2027-02", "2027-03-01", "2027-03-08", "2027-03-10", "2027-03-10"],
    ["2027-03", "2027-04-01", "2027-04-08", "2027-04-10", "2027-04-09"],
    ["2027-04", "2027-05-03", "2027-05-07", "2027-05-10", "2027-05-10"],
    ["2027-05", "2027-06-01", "2027-06-08", "2027-06-10", "2027-06-10"],
    ["2027-06", "2027-07-01", "2027-07-08", "2027-07-10", "2027-07-09"],
    ["2027-07", "2027-08-02", "2027-08-06", "2027-08-10", "2027-08-10"],
    ["2027-08", "2027-09-01", "2027-09-08", "2027-09-10", "2027-09-10"],
    ["2027-09", "2027-10-01", "2027-10-08", "2027-10-10", "2027-10-08"],
    ["2027-10", "2027-11-02", "2027-11-08", "2027-11-10", "2027-11-10"],
    ["2027-11", "2027-12-01", "2027-12-08", "2027-12-10", "2027-12-10"],
    ["2027-12", "2028-01-03", "2028-01-07", "2028-01-10", "2028-01-10"],
  ])("clients payés en %s", (mois, premier, dernier, limite, limiteOuvree) => {
    expect(fenetreDeVersement(mois)).toEqual({ premier, dernier });
    expect(dateLimite(mois)).toEqual({ jour: limite, dernierJourOuvre: limiteOuvree });
  });

  it("de 2027 à 2036, chaque jour de paiement est versé en 40 jours au plus", () => {
    let maximum = 0;
    let vus = 0;
    for (let j = "2027-01-01"; j <= "2036-12-31"; j = ajouterJours(j, 1)) {
      const mois = moisDuPaiement(jour(j));
      expect(mois).toBe(j.slice(0, 7));
      const { premier, dernier } = fenetreDeVersement(mois);
      const limite = dateLimite(mois);
      const suivant = moisSuivant(mois);
      expect(premier.slice(0, 7)).toBe(suivant);
      expect(premier <= dernier && dernier <= `${suivant}-08`).toBe(true);
      expect(estJourCivilOuvre(premier) && estJourCivilOuvre(dernier)).toBe(true);
      expect(limite.jour).toBe(`${suivant}-10`);
      expect(dernier <= limite.dernierJourOuvre && limite.dernierJourOuvre <= limite.jour).toBe(
        true,
      );
      maximum = Math.max(maximum, joursRestants(limite.jour, j));
      vus += 1;
    }
    expect(vus).toBe(3653);
    expect(maximum).toBe(40);
  }, 5_000);

  it("février bissextile : le 29 reste en février, versé en mars", () => {
    expect(moisDuPaiement(jour("2028-02-29"))).toBe("2028-02");
    expect(dateLimite("2028-02").jour).toBe("2028-03-10");
  });
});

describe("versement mensuel : heure de Paris", () => {
  it.each([
    ["2027-01-31T22:59:00Z", "2027-01"], // 31/01 à 23 h 59 à Paris
    ["2027-01-31T23:01:00Z", "2027-02"], // 01/02 à 0 h 01 à Paris
    ["2027-07-31T21:59:00Z", "2027-07"], // heure d'été
    ["2027-07-31T22:01:00Z", "2027-08"],
    ["2026-12-31T23:01:00Z", "2027-01"],
  ])("%s compte pour %s", (instant, mois) => {
    expect(moisDuPaiement(new Date(instant))).toBe(mois);
  });

  it("décembre est versé en janvier de l'année suivante", () => {
    expect(moisSuivant("2027-12")).toBe("2028-01");
  });

  it("une date ou un mois illisible est refusé", () => {
    expect(() => moisDuPaiement(new Date("x"))).toThrow();
    expect(() => fenetreDeVersement("2027-13")).toThrow();
    expect(() => dateLimite("2027-1")).toThrow();
  });
});

describe("versement mensuel : où va une somme", () => {
  const somme = (j: string) => ({ paiementIntegral: jour(j) });

  it.each([
    ["2027-01-01", "2027-02-04", "a_virer"],
    ["2027-01-31", "2027-02-04", "a_virer"],
    ["2027-01-31", "2027-02-20", "a_virer"], // toujours le mois précédent
    ["2027-02-01", "2027-02-04", "mois_en_cours"],
    ["2026-12-31", "2027-02-04", "a_regler_a_part"],
    ["2026-12-31", "2027-01-04", "a_virer"],
    ["2027-03-02", "2027-02-04", "mois_en_cours"], // date en avance : jamais à virer
  ])("payé le %s, regardé le %s : %s", (paiement, maintenant, classe) => {
    expect(classer(somme(paiement), jour(maintenant))).toBe(classe);
  });

  it("le changement de mois suit Paris, pas l'heure universelle", () => {
    const paye = { paiementIntegral: jour("2027-01-15") };
    expect(classer(paye, new Date("2027-01-31T22:59:00Z"))).toBe("mois_en_cours");
    expect(classer(paye, new Date("2027-01-31T23:01:00Z"))).toBe("a_virer");
  });
});

describe("contrats signés à 30 jours : l'échéance qui tombe avant le versement est signalée", () => {
  it.each([
    ["2026-12-28", "aucun"],
    ["2026-12-31", "aucun"],
    ["2027-01-01", "toujours"],
    ["2027-01-02", "selon_le_jour"],
    ["2027-01-08", "selon_le_jour"],
    ["2027-01-09", "aucun"], // due le 8, dernier jour de versement
    ["2027-01-20", "aucun"],
    ["2027-02-01", "selon_le_jour"],
    ["2027-03-01", "toujours"],
    ["2027-03-02", "selon_le_jour"],
    ["2027-03-31", "aucun"],
  ])("payé le %s : %s", (paiement, signal) => {
    const paiementIntegral = jour(paiement);
    // échéance réelle des contrats signés : émission le jour du paiement
    const echeance = echeancePaiement(paiementIntegral, paiementIntegral);
    expect(signalerEcheance({ paiementIntegral }, echeance)).toBe(signal);
  });

  it("le signal ne change pas le classement", () => {
    const paye = { paiementIntegral: jour("2027-01-01") };
    expect(classer(paye, jour("2027-02-02"))).toBe("a_virer");
  });
});
