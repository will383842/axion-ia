/**
 * Lot S6 — la relance d'impayé nomme le débiteur tel qu'imprimé sur la facture,
 * juste après le numéro, dans les quatre tons. Sans la clé `nomSurFacture`
 * (e-mails déjà en file), la phrase est celle d'avant, au caractère près.
 */

import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";
import { qualiopiRelanceImpayeeSubject } from "../qualiopi-relance-impayee";

const CHARGE = {
  destinataireNom: "Zoé Sentinelle",
  numeroFacture: "AXI-FACT-2026-099",
  montantDu: "300,00 € TTC",
  dateEcheance: "12/09/2026",
  joursRetard: 17,
};

const N = "AXI-FACT-2026-099";
const AU_NOM = ", établie au nom de Société Témoin";

/** Début de la phrase de chaque ton, en fonction de la formule de la créance. */
const PHRASES: ReadonlyArray<{ ton: string; debut: (i: string, nom: string) => string }> = [
  {
    ton: "rappel",
    debut: (i, nom) =>
      `Bonjour, sauf erreur de notre part, ${i} ${N}${nom}, d’un montant de 300,00 € TTC, demeure en attente de règlement.`,
  },
  {
    ton: "ferme",
    debut: (i, nom) =>
      `Bonjour, malgré nos précédents messages, ${i} ${N}${nom}, d’un montant de 300,00 € TTC, reste impayé${i === "la facture" ? "e" : ""}.`,
  },
  {
    ton: "mise_en_demeure",
    debut: (i, nom) =>
      `Bonjour, par la présente, nous vous mettons en demeure de régler ${i} ${N}${nom}, d’un montant de 300,00 € TTC, ${i === "la facture" ? "échue" : "dont l’échéance est dépassée"} depuis le 12/09/2026, soit 17 jours de retard.`,
  },
  {
    ton: "avant_contentieux",
    debut: (i, nom) =>
      `${i.charAt(0).toUpperCase()}${i.slice(1)} ${N}${nom}, d’un montant de 300,00 € TTC, demeure impayé${i === "la facture" ? "e" : ""} 17 jours`,
  },
];

const rendre = async (extra: Record<string, unknown>): Promise<string> => {
  const r = await renderEmailTemplate("qualiopi-relance-impayee", "fr", { ...CHARGE, ...extra });
  return r.text.replace(/\s+/g, " ").replace(/'/g, "’");
};

describe.each(PHRASES)("relance d'impayé, ton $ton", ({ ton, debut }) => {
  it.each([
    [false, "la facture"],
    [true, "le solde de la facture"],
  ])("solde partiel %s : nom de la facture après le numéro", async (soldePartiel, intitule) => {
    const texte = await rendre({ ton, soldePartiel, nomSurFacture: " Société Témoin " });
    expect(texte).toContain(debut(intitule, AU_NOM));
  });

  it.each([
    [false, "la facture", undefined],
    [true, "le solde de la facture", undefined],
    [false, "la facture", "   "],
    [true, "le solde de la facture", ""],
  ])("solde %s sans nom (%#) : phrase d'avant", async (soldePartiel, intitule, nomSurFacture) => {
    const texte = await rendre({ ton, soldePartiel, nomSurFacture });
    expect(texte).toContain(debut(intitule, ""));
    expect(texte).not.toContain("au nom de");
  });
});

describe("mise en demeure sans date d'échéance", () => {
  it.each([
    [false, "échue."],
    [true, "dont l’échéance est dépassée."],
  ])("solde partiel %s : la phrase reste correcte", async (soldePartiel, fin) => {
    for (const dateEcheance of ["non renseignée", ""]) {
      const texte = await rendre({ ton: "mise_en_demeure", soldePartiel, dateEcheance });
      expect(texte).toContain(`300,00 € TTC, ${fin}`);
      expect(texte).not.toContain("depuis le");
    }
  });
});

describe("objet de la mise en demeure — accord", () => {
  it.each([
    [false, `MISE EN DEMEURE : facture ${N} impayée`],
    [true, `MISE EN DEMEURE : solde de la facture ${N} impayé`],
  ])("solde partiel %s", (soldePartiel, attendu) => {
    const charge = { ...CHARGE, ton: "mise_en_demeure", soldePartiel };
    expect(qualiopiRelanceImpayeeSubject("fr", charge)).toBe(attendu);
  });
});
