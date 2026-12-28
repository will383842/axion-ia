// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  factureEteinteParAvoir,
  factureEteinteSansPaiement,
  htCompteSurDevisCents,
  htEngageCents,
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

describe("htCompteSurDevisCents", () => {
  it.each([
    ["sans avoir", [], 30_000],
    ["avoir partiel", [avoir(-10_000)], 20_000],
    ["deux avoirs partiels", [avoir(-10_000), avoir(-5_000)], 15_000],
    ["avoir total : au brut", [avoir(-30_000)], 30_000],
    ["geste commercial : la vente reste facturée", [avoir(-10_000, "emise", true)], 30_000],
    ["avoir annulé", [avoir(-10_000, "annulee")], 30_000],
  ])("%s", (_cas, avoirs, attendu) => {
    const f = { statut: "emise", montantHtCents: 30_000, avoirs };
    expect(htCompteSurDevisCents({ ...f, payments: [] })).toBe(attendu);
    // Un encaissement échoué ou en attente n'est pas un encaissement.
    expect(
      htCompteSurDevisCents({ ...f, payments: [{ status: "failed" }, { status: "pending" }] }),
    ).toBe(attendu);
  });

  it.each([
    ["payée", { statut: "payee", payments: [] }],
    [
      "partiellement encaissée",
      { statut: "partiellement_payee", payments: [{ status: "failed" }, { status: "succeeded" }] },
    ],
    ["encaissements non lus", { statut: "emise" }],
  ])("%s, avoir partiel ou total : au brut", (_cas, f) => {
    for (const ht of [-10_000, -30_000]) {
      expect(htCompteSurDevisCents({ ...f, montantHtCents: 30_000, avoirs: [avoir(ht)] })).toBe(
        30_000,
      );
    }
  });
});

describe("htEngageCents", () => {
  const euros = (ht: number, statut = "emise", gesteCommercial = false) => ({
    statut,
    gesteCommercial,
    montantHtCents: -ht * 100,
    montantTvaCents: -ht * 20,
    montantTtcCents: -ht * 120,
  });
  const recu = (ht: number, status = "succeeded") => ({ status, amountCents: ht * 120 });
  const facture = {
    statut: "emise",
    montantHtCents: 100_000,
    montantTvaCents: 20_000,
    montantTtcCents: 120_000,
  };

  it.each([
    ["sans avoir ni encaissement", [], [], 1000],
    ["600 € reçus, avoir de 400 €", [euros(400)], [recu(600)], 600],
    ["600 € reçus en deux fois, avoir de 400 €", [euros(400)], [recu(200), recu(400)], 600],
    ["200 € reçus, avoir de 400 €", [euros(400)], [recu(200)], 600],
    ["tout reçu, avoir de 100 €", [euros(100)], [recu(1000)], 1000],
    ["700 € reçus, avoir de 400 € : 100 € remboursés", [euros(400)], [recu(700)], 700],
    ["encaissement en échec", [euros(100)], [recu(1000, "failed")], 900],
    ["avoir annulé", [euros(100, "annulee")], [recu(600)], 1000],
    ["geste commercial après paiement", [euros(100, "emise", true)], [recu(1000)], 1000],
    [
      "geste de 200 € et avoir de 100 €, tout reçu",
      [euros(200, "emise", true), euros(100)],
      [recu(1000)],
      1000,
    ],
  ])("%s", (_cas, avoirs, payments, attendu) => {
    expect(htEngageCents({ ...facture, avoirs, payments })).toBe(attendu * 100);
  });

  it("facture « payée » sans encaissement enregistré : reçue en entier", () => {
    const f = { ...facture, statut: "payee", avoirs: [euros(100)], payments: [] };
    expect(htEngageCents(f)).toBe(100_000);
  });

  it("un centime d'arrondi de TVA n'est pas un remboursement", () => {
    const payments = [{ status: "succeeded", amountCents: 72_001 }];
    expect(htEngageCents({ ...facture, avoirs: [euros(400)], payments })).toBe(60_000);
  });

  it("deux avoirs arrondis chacun au centime, tout reçu : au brut, pas un centime libéré", () => {
    const a = {
      statut: "emise",
      montantHtCents: -332,
      montantTvaCents: -66,
      montantTtcCents: -398,
    };
    expect(htEngageCents({ ...facture, avoirs: [a, a], payments: [recu(1000)] })).toBe(100_000);
  });

  it("333,33 € tout reçus, avoir de 200,02 € : au brut", () => {
    const f = { statut: "payee", montantHtCents: 33_333, montantTvaCents: 6667 };
    const a = { statut: "emise", montantHtCents: -20_002, montantTvaCents: -4000 };
    const payments = [{ status: "succeeded", amountCents: 40_000 }];
    expect(htEngageCents({ ...f, avoirs: [a], payments })).toBe(33_333);
  });

  it.each([
    ["après l'avoir : il rend de l'argent, 400 € restent libérés", 2, 600],
    ["avant l'avoir : 200 € reçus en trop, l'avoir les rembourse", 0, 800],
  ])("600 € reçus, avoir de 400 €, geste de 200 € %s", (_cas, jour, attendu) => {
    const le = (n: number) => ({ createdAt: new Date(2027, 2, 10 + n) });
    const avoirs = [
      { ...euros(400), ...le(1) },
      { ...euros(200, "emise", true), ...le(jour) },
    ];
    expect(htEngageCents({ ...facture, avoirs, payments: [recu(600)] })).toBe(attendu * 100);
  });

  it("encaissements non lus : le net des avoirs", () => {
    expect(htEngageCents({ ...facture, avoirs: [euros(100)] })).toBe(90_000);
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
