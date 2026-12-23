/**
 * Le contrat PROPOSÉ à un nouvel apporteur (interrupteurs 2.11 et 2.12 allumés) suit la règle de remboursement
 * en vigueur (`journee-ia-commun.ts`, CGV art. 47.10).
 *
 * Contre-preuve : la 2.11, qui porte encore l'ancienne règle, doit être signalée.
 */
import { describe, expect, it } from "vitest";

import { ANCIENNE_REGLE } from "@/content/__tests__/ancienne-regle-remboursement";
import {
  DELAI_DEMANDE_REMBOURSEMENT_JOURS,
  DELAI_REPONSE_REMBOURSEMENT_JOURS,
  DELAI_VIREMENT_REMBOURSEMENT_JOURS,
  SEUIL_REMBOURSEMENT_EUR,
} from "@/content/journee-ia-commun";

import { CONTRAT_V2_11_MARKDOWN } from "../contrat-v2-11";
import { choisirVersionASigner } from "../version-a-signer";

const DELAIS_EN_VIGUEUR: readonly number[] = [
  DELAI_DEMANDE_REMBOURSEMENT_JOURS,
  DELAI_REPONSE_REMBOURSEMENT_JOURS,
  DELAI_VIREMENT_REMBOURSEMENT_JOURS,
];

const norme = (t: string): string => t.replace(/\s+/g, " ");

/** Ce qui, dans un gabarit, contredit la règle en vigueur (liste vide : conforme). */
function ecarts(gabarit: string): string[] {
  const fautes: string[] = [];
  const ancienne = ANCIENNE_REGLE.exec(norme(gabarit));
  if (ancienne) fautes.push(`ancienne règle : « ${ancienne[0]} »`);
  const garantie = gabarit.split("\n").filter((l) => l.startsWith("**Garantie.**"));
  if (garantie.length !== 1) return [...fautes, "paragraphe « Garantie » absent ou en double"];
  const ligne = norme(garantie[0]!);
  if (!ligne.includes("47.10")) fautes.push("la Garantie ne cite pas l'article 47.10");
  for (const m of ligne.matchAll(/(\d[\d .]*)\s?(?:€|euros?|EUR)/g)) {
    if (Number(m[1]!.replace(/[ .]/g, "")) !== SEUIL_REMBOURSEMENT_EUR) {
      fautes.push(`montant : « ${m[0]} »`);
    }
  }
  for (const m of ligne.matchAll(/(\d+)\s?(?:\([^)]*\)\s?)?jours?/g)) {
    if (!DELAIS_EN_VIGUEUR.includes(Number(m[1]))) fautes.push(`délai : « ${m[0]} »`);
  }
  if (/jours?\s+ouvr/i.test(ligne)) fautes.push("délai en jours ouvrés ou ouvrables");
  return fautes;
}

describe("le contrat proposé suit la règle de remboursement", () => {
  it("interrupteurs allumés, jamais signé : aucun écart", () => {
    const c = choisirVersionASigner({
      allume: true,
      allume2_12: true,
      signatureAnterieure: null,
    });
    expect(ecarts(c.gabarit!)).toEqual([]);
  });

  it("contre-preuve : la 2.11 est signalée", () => {
    expect(ecarts(CONTRAT_V2_11_MARKDOWN).join(" ")).toContain("ancienne règle");
  });

  it("contre-preuve : un autre montant dans la Garantie est signalé", () => {
    expect(ecarts("**Garantie.** art. 47.10, sous 9 000 € HT.")).toEqual(["montant : « 9 000 € »"]);
  });

  it.each([
    ["60 jours", ["délai : « 60 jours »"]],
    ["45 (quarante-cinq) jours", ["délai : « 45 (quarante-cinq) jours »"]],
    ["10 jours ouvrés", ["délai : « 10 jours »", "délai en jours ouvrés ou ouvrables"]],
    ["30 jours ouvrables", ["délai en jours ouvrés ou ouvrables"]],
  ])("contre-preuve : « %s » dans la Garantie est signalé", (delai, attendu) => {
    expect(ecarts(`**Garantie.** art. 47.10, sous ${delai}.`)).toEqual(attendu);
  });

  it("les délais en vigueur ne sont pas signalés", () => {
    const delais = DELAIS_EN_VIGUEUR.map((n) => `${n} jours`).join(", ");
    expect(ecarts(`**Garantie.** art. 47.10, sous ${delais}.`)).toEqual([]);
  });
});
