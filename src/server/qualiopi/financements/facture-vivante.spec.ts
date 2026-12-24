// @vitest-environment node
import { describe, expect, it } from "vitest";

import { factureEteinteSansPaiement, type FactureEteinteInput } from "./facture-vivante";

const avoir = (
  montantHtCents: number,
  statut = "emise",
  gesteCommercial = false,
): { statut: string; montantHtCents: number; gesteCommercial: boolean } => ({
  statut,
  montantHtCents,
  gesteCommercial,
});

const facture = (surcharge: Partial<FactureEteinteInput> = {}): FactureEteinteInput => ({
  statut: "emise",
  montantHtCents: 70000,
  avoirs: [avoir(-70000)],
  payments: [],
  ...surcharge,
});

describe("factureEteinteSansPaiement", () => {
  it("avoir total, rien d'encaissé → éteinte (en un ou plusieurs avoirs)", () => {
    expect(factureEteinteSansPaiement(facture())).toBe(true);
    expect(
      factureEteinteSansPaiement(facture({ avoirs: [avoir(-40000), avoir(-30000, "payee")] })),
    ).toBe(true);
    // Un encaissement échoué ou en attente n'est pas un encaissement.
    expect(
      factureEteinteSansPaiement(
        facture({ payments: [{ status: "failed" }, { status: "pending" }] }),
      ),
    ).toBe(true);
  });

  it.each<[string, Partial<FactureEteinteInput>]>([
    ["un centime manque", { avoirs: [avoir(-69999)] }],
    ["avoir partiel", { avoirs: [avoir(-30000)] }],
    ["facture payée", { statut: "payee" }],
    ["facture annulée", { statut: "annulee" }],
    ["encaissement partiel", { payments: [{ status: "succeeded" }] }],
    ["geste commercial", { avoirs: [avoir(-70000, "emise", true)] }],
    ["avoir annulé", { avoirs: [avoir(-70000, "annulee")] }],
    ["avoir brouillon", { avoirs: [avoir(-70000, "brouillon")] }],
    ["aucun avoir", { avoirs: [] }],
    ["aucun avoir et montant nul", { avoirs: [], montantHtCents: 0 }],
  ])("%s → pas éteinte", (_nom, surcharge) => {
    expect(factureEteinteSansPaiement(facture(surcharge))).toBe(false);
  });

  it.each(["statut", "avoirs", "payments"] as const)("champ %s absent → pas éteinte", (champ) => {
    const incomplete = { ...facture() };
    delete incomplete[champ];
    expect(factureEteinteSansPaiement(incomplete)).toBe(false);
  });
});
