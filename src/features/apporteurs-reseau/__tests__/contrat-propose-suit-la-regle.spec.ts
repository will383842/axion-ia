/**
 * Le contrat PROPOSÉ à un nouvel apporteur (interrupteurs 2.11 et 2.12 allumés) suit la règle de remboursement
 * en vigueur (`journee-ia-commun.ts`, CGV art. 47.10).
 *
 * Contre-preuve : la 2.11, qui porte encore l'ancienne règle, doit être signalée.
 */
import { describe, expect, it } from "vitest";

import { ANCIENNE_REGLE } from "@/content/__tests__/ancienne-regle-remboursement";
import { SEUIL_REMBOURSEMENT_EUR } from "@/content/journee-ia-commun";

import { CONTRAT_V2_11_MARKDOWN } from "../contrat-v2-11";
import { choisirVersionASigner } from "../version-a-signer";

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
});
