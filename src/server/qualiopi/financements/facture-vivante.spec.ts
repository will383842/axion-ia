// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  factureEteinteParAvoir,
  factureEteinteSansPaiement,
  type FactureEteinteInput,
} from "./facture-vivante";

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

describe("factureEteinteParAvoir", () => {
  const f = { montantHtCents: 10_003, montantTvaCents: 2_001, montantTtcCents: 12_004 };
  const a = (montantHtCents: number, montantTtcCents: number | null, statut = "emise") => ({
    statut,
    montantHtCents,
    montantTvaCents: Math.round(montantHtCents / 5),
    montantTtcCents,
  });

  it.each([
    ["sans avoir", [], false],
    ["avoir partiel", [a(-5001, -6001)], false],
    ["avoir total annulé", [a(-10_003, -12_004, "annulee")], false],
    ["avoir total", [a(-10_003, -12_004)], true],
    ["HT net nul, 1 centime de TTC", [a(-5001, -6001), a(-5002, -6002)], true],
    ["TTC net nul, HT net positif", [a(-9000, -12_004)], true],
    ["TTC de l'avoir absent : HT + TVA", [a(-10_003, null)], true],
  ])("%s", (_cas, avoirs, attendu) => {
    expect(factureEteinteParAvoir({ ...f, avoirs })).toBe(attendu);
  });

  it("facture sans TTC : repli HT + TVA", () => {
    const sansTtc = { ...f, montantTtcCents: null };
    expect(factureEteinteParAvoir({ ...sansTtc, avoirs: [a(-5001, -6001)] })).toBe(false);
    expect(factureEteinteParAvoir({ ...sansTtc, avoirs: [a(-9000, -12_004)] })).toBe(true);
  });
});
