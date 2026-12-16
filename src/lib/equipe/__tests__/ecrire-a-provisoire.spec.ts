import { describe, expect, it } from "vitest";

import { TEXTES_ECRIRE_A_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-textes";
import { motsInterdits } from "@/lib/equipe/garde-independance";
import { etapesApres, mentionTransmission, sousTitreEcrireA } from "../ecrire-a";

describe("Écrire à Prénom : variante provisoire (D7)", () => {
  it("dit que le message est reçu par Axion-IA.com seule, sans promettre d'information à la personne", () => {
    expect(sousTitreEcrireA("Marie", "f", true)).toBe(TEXTES_ECRIRE_A_PROVISOIRE.sousTitre);
    expect(sousTitreEcrireA("Marie", "f", true)).not.toMatch(/informé/);
    expect(mentionTransmission("Marie", true)).toMatch(/restent chez Axion-IA\.com/);
    expect(mentionTransmission("Marie", true)).not.toMatch(/Marie/);
    expect(etapesApres("Marie", "f", true)).toEqual(TEXTES_ECRIRE_A_PROVISOIRE.etapes);
  });
  it("la page validée garde ses textes actuels, mot pour mot", () => {
    expect(sousTitreEcrireA("Marie", "f")).toBe(
      "Quelques lignes suffisent. Axion-IA.com vous répond, et Marie peut en être informée.",
    );
    expect(mentionTransmission("Marie")).toBe(
      "Axion-IA.com peut transmettre votre message et vos coordonnées à Marie pour y donner suite. Aucune revente, aucun profilage.",
    );
    expect(etapesApres("Marie", "f")[1]).toBe(
      "Axion-IA.com vous répond, et Marie peut en être informée.",
    );
  });
  it("aucun mot « provisoire » (D6) ni vocabulaire interdit sur le site", () => {
    const tout = [
      TEXTES_ECRIRE_A_PROVISOIRE.sousTitre,
      TEXTES_ECRIRE_A_PROVISOIRE.mention,
      ...TEXTES_ECRIRE_A_PROVISOIRE.etapes,
    ].join(" ");
    expect(tout.toLowerCase()).not.toContain("provisoire");
    expect(motsInterdits(tout, "public")).toEqual([]);
  });
});
