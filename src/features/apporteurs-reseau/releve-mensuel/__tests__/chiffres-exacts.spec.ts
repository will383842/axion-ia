/**
 * Relevé mensuel : chiffres « en attente » et « virés » exacts quand une autofacture porte une ligne
 * retenue ou une reprise imputée. Montants fictifs ; franchise de TVA sauf mention.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { ACTIVITE_NEUTRALISATION } from "../../commissions";
import { PREFIXE_PALIER_REPRISE } from "../../resiliation";
import {
  ACTIVITE_NEUTRALISATION as NEUTRALISATION_DU_CALCUL,
  PREFIXE_PALIER_REPRISE as PREFIXE_DU_CALCUL,
  calculerReleve,
  totauxDenormalises,
} from "../calcul";
import { empreinteContenu, empreinteControle } from "../empreinte";
import { textesDuReleve } from "../pdf";
import type { CommissionLue, PieceLue } from "../types";
import { commission, piece } from "./fixtures";

const d = (jourIso: string) => new Date(`${jourIso}T10:00:00Z`);
const A = "AXI-APP-2026-0001";

/** Ligne facturée sur l'autofacture A le 15/10, pas encore virée. */
const due = (id: string, montant: number, over: Partial<CommissionLue> = {}) =>
  commission({ id, montantCents: montant, ...over });
const retenue = (id: string, montant: number) => due(id, montant, { statut: "retenue" });

/** Avoir de neutralisation de la ligne `origine`, tel que l'écrit `retenir()`. */
const neutralisation = (origine: string, montant: number, le = "2026-10-20", avoir = "AV-1") =>
  commission({
    id: `n-${origine}`,
    activite: ACTIVITE_NEUTRALISATION,
    palier: `${PREFIXE_PALIER_REPRISE}${origine}`,
    statut: "reprise",
    montantCents: -montant,
    avoirNumero: avoir,
    autofactureEmiseAt: d(le),
    verseeAt: d(le),
    majAt: d(le),
  });

/** Reprise d'une commission d'une autre affaire, déduite de l'autofacture A. */
const repriseImputee = (montant: number, over: Partial<CommissionLue> = {}) =>
  commission({
    id: "rep",
    palier: `${PREFIXE_PALIER_REPRISE}ancienne`,
    statut: "reprise",
    montantCents: -montant,
    avoirNumero: "AV-9",
    ...over,
  });

const franchise = (
  numero: string,
  ht: number,
  le = "2026-10-15",
  genre: "facture" | "avoir" = "facture",
) =>
  piece({
    numero,
    genre,
    regimeTva: "franchise_293b",
    totalHtCents: ht,
    totalTvaCents: 0,
    totalTtcCents: ht,
    emiseAt: d(le),
  });
const facture = (ht: number) => franchise(A, ht);
const avoir = (ht: number, le = "2026-10-20", numero = "AV-1") =>
  franchise(numero, ht, le, "avoir");

const octobre = (commissions: CommissionLue[], pieces: PieceLue[]) =>
  calculerReleve({ periode: "2026-10", preparationAt: d("2026-11-02"), commissions, pieces });
const novembre = (commissions: CommissionLue[], pieces: PieceLue[]) =>
  calculerReleve({ periode: "2026-11", preparationAt: d("2026-12-02"), commissions, pieces });

const nonVire = (r: ReturnType<typeof octobre>) =>
  r.contenu.report.facturesNonVirees.map((f) => f.htCents);
const vire = (r: ReturnType<typeof octobre>) => r.contenu.totaux.vireTtcCents;

it("les littéraux copiés dans le calcul égalent les constantes d'origine", () => {
  expect(NEUTRALISATION_DU_CALCUL).toBe(ACTIVITE_NEUTRALISATION);
  expect(PREFIXE_DU_CALCUL).toBe(PREFIXE_PALIER_REPRISE);
});

it("PDF : le montant non viré est annoncé « après avoirs »", () => {
  const { contenu } = octobre([due("a", 50_000)], [facture(50_000)]);
  const texte = textesDuReleve(contenu, { numero: "REL-2026-10-0001", destinataire: "Fictif" });
  expect(texte.join("\n")).toMatch(/HT après avoirs, non virée à la coupure/);
});

describe("ligne retenue puis neutralisée par un avoir", () => {
  const pieces = [facture(80_000), avoir(30_000)];

  it("500 + 300 retenue, rien de viré : non viré 500", () => {
    const r = octobre(
      [due("a", 50_000), retenue("b", 30_000), neutralisation("b", 30_000)],
      pieces,
    );
    expect(nonVire(r)).toEqual([50_000]);
    expect(r.contenu.report.facturesNonVirees[0]!.nbLignes).toBe(1);
    expect(totauxDenormalises(r.contenu).enAttenteHtCents).toBe(50_000);
  });

  it("même cas, 500 virée : viré 500, non viré vide", () => {
    const r = octobre(
      [
        due("a", 50_000, { verseeAt: d("2026-10-25") }),
        retenue("b", 30_000),
        neutralisation("b", 30_000),
      ],
      pieces,
    );
    expect(vire(r)).toBe(50_000);
    expect(nonVire(r)).toEqual([]);
  });

  it("200 + 300 retenue, 200 virée : viré 200, aucune anomalie", () => {
    const r = octobre(
      [
        due("a", 20_000, { verseeAt: d("2026-10-25") }),
        retenue("b", 30_000),
        neutralisation("b", 30_000),
      ],
      [facture(50_000), avoir(30_000)],
    );
    expect(vire(r)).toBe(20_000);
    expect(r.anomalies).toEqual([]);
  });

  it("300 seule, retenue : non viré vide, le mois suivant aussi", () => {
    const lignes = [retenue("b", 30_000), neutralisation("b", 30_000)];
    const p = [facture(30_000), avoir(30_000)];
    expect(nonVire(octobre(lignes, p))).toEqual([]);
    expect(nonVire(novembre(lignes, p))).toEqual([]);
  });

  it("avoir émis le 3 de M+1 : non viré de M inchangé, réduit en M+1", () => {
    const lignes = [
      due("a", 50_000),
      retenue("b", 30_000),
      neutralisation("b", 30_000, "2026-11-03"),
    ];
    const p = [facture(80_000), avoir(30_000, "2026-11-03")];
    expect(nonVire(octobre(lignes, p))).toEqual([80_000]);
    expect(nonVire(novembre(lignes, p))).toEqual([50_000]);
  });

  it("neutralisation émise entre deux virements : chaque mois vire ce qui a été payé", () => {
    const lignes = [
      due("a", 20_000, { verseeAt: d("2026-10-25") }),
      retenue("b", 30_000),
      due("c", 50_000, { verseeAt: d("2026-11-10") }),
      neutralisation("b", 30_000, "2026-11-05"),
    ];
    const p = [facture(100_000), avoir(30_000, "2026-11-05")];
    expect(vire(octobre(lignes, p))).toBe(20_000);
    const n = novembre(lignes, p);
    expect(vire(n)).toBe(50_000);
    expect(n.anomalies).toEqual([]);
  });

  it("assujetti 20 % : 500 + 300 HT, 300 retenue, 500 virée : viré 600 TTC", () => {
    const tva = (numero: string, genre: "facture" | "avoir", ht: number) =>
      piece({
        numero,
        genre,
        totalHtCents: ht,
        totalTvaCents: ht / 5,
        totalTtcCents: ht + ht / 5,
        emiseAt: d("2026-10-15"),
      });
    const r = octobre(
      [
        due("a", 50_000, { verseeAt: d("2026-10-25") }),
        retenue("b", 30_000),
        neutralisation("b", 30_000),
      ],
      [tva(A, "facture", 80_000), tva("AV-1", "avoir", 30_000)],
    );
    expect(vire(r)).toBe(60_000);
  });
});

describe("reprise imputée sur l'autofacture", () => {
  const p = [facture(50_000), avoir(20_000, "2026-10-15", "AV-9")];

  it("500 avec reprise de 200 : non viré 300, puis vide une fois virée", () => {
    expect(nonVire(octobre([due("a", 50_000), repriseImputee(20_000)], p))).toEqual([30_000]);
    const virees = [
      due("a", 50_000, { verseeAt: d("2026-10-25") }),
      repriseImputee(20_000, { verseeAt: d("2026-10-25") }),
    ];
    expect(nonVire(octobre(virees, p))).toEqual([]);
  });

  it("500 virée avec reprise de 100, plus 300 en litige : non viré 300, viré 400", () => {
    const r = octobre(
      [
        due("a", 50_000, { verseeAt: d("2026-10-25") }),
        repriseImputee(10_000, { verseeAt: d("2026-10-25") }),
        due("l", 30_000, { litigeDepuis: d("2026-10-18") }),
      ],
      [facture(80_000), avoir(10_000, "2026-10-15", "AV-9")],
    );
    expect(nonVire(r)).toEqual([30_000]);
    expect(vire(r)).toBe(40_000);
  });

  it("avoir de reprise émis après la coupure : M inchangé", () => {
    const lignes = [due("a", 50_000), repriseImputee(20_000)];
    const tard = [facture(50_000), avoir(20_000, "2026-11-03", "AV-9")];
    expect(nonVire(octobre(lignes, tard))).toEqual([50_000]);
    expect(nonVire(novembre(lignes, tard))).toEqual([30_000]);
  });

  it("reprise plus grosse que la pièce : montant négatif montré, avec une anomalie", () => {
    const r = octobre(
      [due("a", 10_000), repriseImputee(20_000)],
      [facture(10_000), avoir(20_000, "2026-10-15", "AV-9")],
    );
    expect(nonVire(r)).toEqual([-10_000]);
    expect(r.anomalies.map((a) => a.code)).toContain("report_negatif");
  });
});

describe("régimes de TVA mêlés : le reste à virer TTC décide", () => {
  const regime = (
    numero: string,
    ht: number,
    regimeTva: "assujetti" | "franchise_293b",
    genre: "facture" | "avoir" = "facture",
    emiseAt = d("2026-10-15"),
  ) => {
    const tva = regimeTva === "assujetti" ? ht / 5 : 0;
    return piece({
      numero,
      genre,
      regimeTva,
      totalHtCents: ht,
      totalTvaCents: tva,
      totalTtcCents: ht + tva,
      emiseAt,
    });
  };
  const cas = (
    du: number,
    reprise: number,
    regimeFacture: "assujetti" | "franchise_293b",
    regimeAvoir: "assujetti" | "franchise_293b",
  ) =>
    octobre(
      [due("a", du), repriseImputee(reprise)],
      [regime(A, du, regimeFacture), regime("AV-9", reprise, regimeAvoir, "avoir")],
    );
  const anomalies = (r: ReturnType<typeof octobre>) => r.anomalies.map((a) => a.code);

  it("facture assujettie, avoir en franchise de même HT : la TVA reste à virer, pièce montrée", () => {
    const r = cas(20_000, 20_000, "assujetti", "franchise_293b");
    expect(nonVire(r)).toEqual([0]);
    expect(anomalies(r)).not.toContain("report_negatif");
  });

  it("le reste TTC est écrit dans le report et sur le PDF", () => {
    const { contenu } = cas(20_000, 20_000, "assujetti", "franchise_293b");
    expect(contenu.report.facturesNonVirees[0]!.resteTtcCents).toBe(4_000);
    const texte = textesDuReleve(contenu, { numero: "REL-2026-10-0001", destinataire: "Fictif" });
    expect(texte.join("\n")).toMatch(/reste à virer 40(,00)?\s€ TTC/);
  });

  it("régimes identiques : aucune clé de reste TTC, rien de plus sur le PDF", () => {
    const { contenu } = cas(30_000, 20_000, "assujetti", "assujetti");
    expect(contenu.report.facturesNonVirees[0]!).not.toHaveProperty("resteTtcCents");
    const texte = textesDuReleve(contenu, { numero: "REL-2026-10-0001", destinataire: "Fictif" });
    expect(texte.join("\n")).not.toContain("reste à virer");
  });

  it("avoir un peu supérieur en HT mais reste TTC positif : HT réel, aucune anomalie", () => {
    const r = cas(20_000, 21_000, "assujetti", "franchise_293b");
    expect(nonVire(r)).toEqual([-1_000]);
    expect(anomalies(r)).not.toContain("report_negatif");
  });

  it("reste TTC nul : pièce masquée, même avec un HT positif", () => {
    expect(nonVire(cas(24_000, 20_000, "franchise_293b", "assujetti"))).toEqual([]);
  });

  it("reste TTC négatif avec un HT positif : anomalie", () => {
    const r = cas(22_000, 20_000, "franchise_293b", "assujetti");
    expect(nonVire(r)).toEqual([2_000]);
    expect(anomalies(r)).toContain("report_negatif");
  });

  it("régimes identiques : le HT décide, comme avant", () => {
    expect(nonVire(cas(20_000, 20_000, "assujetti", "assujetti"))).toEqual([]);
    const r = cas(20_000, 21_000, "assujetti", "assujetti");
    expect(nonVire(r)).toEqual([-1_000]);
    expect(anomalies(r)).toContain("report_negatif");
  });

  it("avoir émis exactement à la coupure : pas encore déduit", () => {
    const coupure = new Date("2026-10-31T23:00:00Z");
    const r = octobre(
      [due("a", 50_000), repriseImputee(20_000)],
      [facture(50_000), regime("AV-9", 20_000, "franchise_293b", "avoir", coupure)],
    );
    expect(r.contenu.coupureAt).toBe(coupure.toISOString());
    expect(nonVire(r)).toEqual([50_000]);
  });
});

describe("attente d'autofacture levée après la coupure", () => {
  const enAttente = commission({
    id: "w",
    montantCents: 40_000,
    autofactureNumero: null,
    autofactureEmiseAt: null,
    autofactureAttenteMotif: "adresse de l'apporteur",
    autofactureAttenteDepuis: d("2026-10-20"),
    majAt: d("2026-10-20"),
  });
  /** Après l'émission : la date d'attente est GARDÉE, le motif effacé. */
  const facturee = {
    ...enAttente,
    autofactureNumero: A,
    autofactureEmiseAt: d("2026-11-02"),
    autofactureAttenteMotif: null,
    majAt: d("2026-11-02"),
  };
  const p = [franchise(A, 40_000, "2026-11-02")];

  it("en attente en M (400), absente des non virées de M, facturée 400 en M+1", () => {
    const m = octobre([facturee], p);
    expect(m.contenu.report.enAttenteAutofacture.map((e) => e.montantHtCents)).toEqual([40_000]);
    expect(nonVire(m)).toEqual([]);
    expect(novembre([facturee], p).contenu.totaux.factureHtCents).toBe(40_000);
  });

  it("relevé préparé avant l'émission : empreinte de contrôle identique", () => {
    const avant = octobre([enAttente], []).contenu;
    const apres = octobre([facturee], p).contenu;
    expect(empreinteControle(apres)).toBe(empreinteControle(avant));
    expect(empreinteContenu(apres)).not.toBe(empreinteContenu(avant));
  });
});

describe("témoin : sans avoir ni ligne retenue", () => {
  it("le contenu est exactement celui d'avant la correction", () => {
    const { contenu } = octobre(
      [
        due("a", 50_000, { verseeAt: d("2026-10-25") }),
        due("b", 30_000, { litigeDepuis: d("2026-10-18") }),
        due("c", 20_000, { autofactureNumero: "AXI-APP-2026-0002" }),
        commission({
          id: "w",
          autofactureNumero: null,
          autofactureEmiseAt: null,
          autofactureAttenteMotif: "adresse de l'apporteur",
          autofactureAttenteDepuis: d("2026-10-20"),
        }),
      ],
      [facture(80_000), franchise("AXI-APP-2026-0002", 20_000)],
    );
    expect(empreinteContenu(contenu)).toBe(
      "2a4f2623c085c2aa19cb409004db8e0b4d320a980dad2eb41cbc5c82b7bdb6d1",
    );
  });
});
