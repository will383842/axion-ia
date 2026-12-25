import { describe, expect, it } from "vitest";

import { TEXTES_ECRIRE_A_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-textes";
import { motsInterdits } from "@/lib/equipe/garde-independance";
import { etapesApres, mentionTransmission, sousTitreEcrireA } from "../ecrire-a";

describe("Écrire à Prénom : variante provisoire (D7)", () => {
  it("dit que le message est reçu par Axion-IA.com seule, sans promettre d'information à la personne", () => {
    expect(sousTitreEcrireA("Marie", "f", false, true)).toBe(TEXTES_ECRIRE_A_PROVISOIRE.sousTitre);
    expect(sousTitreEcrireA("Marie", "f", false, true)).not.toMatch(/informé/);
    expect(mentionTransmission("Marie", true)).toMatch(/restent chez Axion-IA\.com/);
    // Texte validé le 16/12/2026 : le prénom est inséré, et il ne peut être informé que du nom de l'entreprise.
    expect(mentionTransmission("Marie", true)).toMatch(
      /Marie peut seulement être informé\(e\) du nom/,
    );
    expect(mentionTransmission("Marie", true)).not.toMatch(/coordonnées à Marie|transmett/);
    expect(etapesApres("Marie", "f", false, true)).toEqual(TEXTES_ECRIRE_A_PROVISOIRE.etapes);
  });
  it("la page validée garde ses textes actuels, mot pour mot", () => {
    expect(sousTitreEcrireA("Marie", "f")).toBe(
      "Quelques lignes suffisent. Votre message arrive chez Axion-IA.com, qui vous répond.",
    );
    expect(mentionTransmission("Marie")).toBe(
      "Axion-IA.com peut transmettre votre message et vos coordonnées à Marie pour y donner suite. Aucune revente, aucun profilage.",
    );
    expect(etapesApres("Marie", "f")[1]).toBe(
      "Axion-IA.com reçoit votre message et vous répond. Axion-IA.com prend contact avec vous.",
    );
  });
  it("page provisoire : aucune promesse de délai au nom de la personne, même si la promesse est permise", () => {
    const textes = [
      sousTitreEcrireA("Marie", "f", true, true),
      ...etapesApres("Marie", "f", true, true),
      mentionTransmission("Marie", true),
    ].join(" ");
    expect(textes).not.toMatch(/4 heures|quatre heures|prévenu|a été informé|SIRET/i);
  });
  it("mention validée le 16/12/2026 : le prénom est inséré, la personne n'est informée que du nom de l'entreprise", () => {
    expect(mentionTransmission("Marie", true)).toBe(
      "Pour l'instant, votre message et vos coordonnées restent chez Axion-IA.com : Marie peut seulement être informé(e) du nom de votre entreprise. Aucune revente, aucun profilage.",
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
