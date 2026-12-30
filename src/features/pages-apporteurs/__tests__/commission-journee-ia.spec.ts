import { describe, expect, it } from "vitest";

import { chiffresApporteurs } from "@/components/recrutement/landings/chiffres";
import { FORFAIT_JOURNEE_IA_CENTS } from "@/features/apporteurs-reseau/regles";

import { chiffresPages, euros } from "../chiffres";

// Les pages lisent la commission par journée dans `pricing.ts` ; le calcul réel lit `regles.ts`.
// Si l'un des deux change seul, une page annoncerait un montant que nous ne versons pas.
describe("commission par Journée IA : pages et calcul réel", () => {
  it("annonce sur les pages le montant réellement calculé", () => {
    expect(chiffresPages(true).commissionEur * 100).toBe(FORFAIT_JOURNEE_IA_CENTS);
    expect(chiffresApporteurs().commission).toBe(euros(FORFAIT_JOURNEE_IA_CENTS / 100));
  });
});
