// La prime que la personne facture elle-même : le délai annoncé suit SON contrat.
import { describe, expect, it } from "vitest";

import { texteEtat, type DonneesEtat } from "./textes";

const faits: DonneesEtat = {
  facture: null,
  factureLe: null,
  echeanceLe: null,
  verseeLe: null,
  avoir: null,
  montant: null,
};

describe.each(["facture_a_envoyer", "facture_a_controler"] as const)("%s", (etat) => {
  it("jusqu'à la 2.12 : 30 jours après réception", () => {
    expect(texteEtat(etat, faits)).toContain("au plus tard 30 jours après sa réception");
  });
  it("2.13 : jamais 30 jours", () => {
    expect(texteEtat(etat, { ...faits, auDix: true })).not.toContain("30 jours");
  });
});

it("accord possible : la ligne propose les deux voies, sans délai", () => {
  const t = texteEtat("facture_a_envoyer", { ...faits, accordPossible: true });
  expect(t).toContain(
    "Donnez votre accord plus haut sur cette page, ou envoyez-nous votre facture",
  );
  expect(t).not.toContain("jours");
});

describe("2.13 : facture à envoyer, facture déjà reçue", () => {
  it("à envoyer : le 10 du mois qui suit la réception", () => {
    expect(texteEtat("facture_a_envoyer", { ...faits, auDix: true })).toContain(
      "au plus tard le 10 du mois qui suit sa réception",
    );
  });
  it("déjà reçue, peut-être avant l'avenant : aucune date, le délai du contrat", () => {
    const t = texteEtat("facture_a_controler", { ...faits, auDix: true });
    expect(t).toContain("dans le délai prévu par votre contrat");
    expect(t).not.toContain("le 10 du mois");
  });
});
