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
  it("2.13 : le 10 du mois qui suit la réception, jamais 30 jours", () => {
    const t = texteEtat(etat, { ...faits, auDix: true });
    expect(t).toContain("au plus tard le 10 du mois qui suit sa réception");
    expect(t).not.toContain("30 jours");
  });
});
