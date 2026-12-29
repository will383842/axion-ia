// @vitest-environment node

/**
 * FAC-9 — la vue commune « Virements à faire » et la DAS 2 commune.
 *
 *   · les deux flux sont mis côte à côte, dans l'ordre de la date cible, sans
 *     qu'aucun montant ne change (contre-calcul : la somme de la vue = la somme
 *     des pièces lues) ;
 *   · la date cible est le dernier jour ouvré au plus tard à l'échéance ;
 *   · les flux apporteurs sont lus par LEUR fonction, inchangée (garde statique) ;
 *   · DAS 2 commune : un seul seuil apprécié par SIREN, avoirs déduits, formules
 *     de tableur neutralisées.
 *
 * Les égalités avec la zone Qualiopi (statuts dus, seuil du paiement par mission)
 * sont vérifiées DANS cette zone : `argent/__tests__/paiements-sortants-sources.spec.ts`.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ mensuel: false }));
vi.mock("@/features/apporteurs-reseau/interrupteur-versement-mensuel", () => ({
  versementMensuelActif: () => h.mensuel,
}));
vi.mock("@/features/apporteurs-reseau/facturation", () => ({
  lireVirementsAFaire: async () => [
    {
      numero: "AXI-APP-ESSAI-1",
      apporteurId: "a1",
      apporteur: "Camille Essai",
      totalCents: 1_000,
      emissionAt: new Date("2027-01-11T09:00:00Z"),
      paiementIntegralAt: new Date("2027-01-08T09:00:00Z"),
    },
  ],
}));
vi.mock("@/features/apporteurs-reseau/virement-compte", () => ({
  enrichirVirements: async () => new Map(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { trainerStatement: { findMany: async () => [] } } }));

import { etatEcheances, jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { construireDas2Commune, regrouperRelevesPayes } from "../das2";
import { SEUIL_DAS2_COMMUN_CENTS } from "../parametres";
import {
  couleurDe,
  lireVirementsSortants,
  ordonnerVirements,
  totauxVirements,
  type VirementLu,
} from "../virements";

const v = (o: Partial<VirementLu> & Pick<VirementLu, "flux" | "montantCents">): VirementLu => ({
  pieceId: `${o.flux}-${o.montantCents}`,
  beneficiaireId: "b",
  beneficiaire: "Bénéficiaire",
  reference: null,
  emissionAt: new Date("2026-11-01T10:00:00Z"),
  echeance: null,
  ...o,
});

describe("vue commune — ordre, dates cibles, couleurs", () => {
  it("formateurs par date cible, puis apporteurs sans échéance par ancienneté ; montants intacts", () => {
    const lus: VirementLu[] = [
      v({ flux: "apporteur", montantCents: 12_000, emissionAt: new Date("2026-11-20T10:00:00Z") }),
      v({ flux: "formateur", montantCents: 35_000, echeance: "2026-12-05" }), // samedi → 04/12
      v({ flux: "formateur", montantCents: 112_800, echeance: "2026-12-13" }), // dimanche → 11/12
      v({ flux: "apporteur", montantCents: 8_000, emissionAt: new Date("2026-11-02T10:00:00Z") }),
      v({ flux: "formateur", montantCents: 70_000, echeance: "2026-12-26" }), // 25/12 férié → 24/12
    ];
    const vue = ordonnerVirements(lus, "2026-11-30");
    expect(vue.map((x) => [x.flux, x.montantCents, x.dateCible, x.couleur])).toEqual([
      ["formateur", 35_000, "2026-12-04", "orange"],
      ["formateur", 112_800, "2026-12-11", "a_venir"],
      ["formateur", 70_000, "2026-12-24", "a_venir"],
      ["apporteur", 8_000, null, "sans_echeance"],
      ["apporteur", 12_000, null, "sans_echeance"],
    ]);
    // Contre-calcul : la vue ne crée, ne perd ni ne modifie aucun centime.
    const t = totauxVirements(vue);
    expect(t.total).toBe(lus.reduce((s, x) => s + x.montantCents, 0));
    expect(t.parFlux).toEqual({ apporteur: 20_000, formateur: 217_800 });
  });

  it("rouge une fois la date cible passée", () => {
    expect(couleurDe("2026-12-04", "2026-12-05")).toBe("rouge");
    expect(couleurDe("2026-12-04", "2026-11-28")).toBe("a_venir");
    expect(couleurDe(null, "2026-12-05")).toBe("sans_echeance");
    const vue = ordonnerVirements(
      [v({ flux: "formateur", montantCents: 1, echeance: "2026-12-05" })],
      "2026-12-07",
    );
    expect(totauxVirements(vue).enRetard).toBe(1);
  });
});

describe("vue commune — sources uniques", () => {
  it("le seuil DAS 2 commun vaut la valeur prudente de 1 200 €", () => {
    expect(SEUIL_DAS2_COMMUN_CENTS).toBe(120_000);
  });

  it("les apporteurs sont lus par leurs fonctions existantes ; rien n'est écrit", () => {
    const src = (f: string) =>
      readFileSync(path.join(process.cwd(), "src/server/paiements-sortants", f), "utf8");
    for (const f of ["virements.ts", "das2.ts"]) {
      expect(src(f), f).not.toMatch(
        /\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(/,
      );
      expect(src(f), f).not.toMatch(/commissionApporteur/);
      expect(src(f), f).not.toMatch(/from "@\/server\/qualiopi/);
    }
    expect(src("virements.ts")).toMatch(/lireVirementsAFaire\(\)/);
    expect(src("das2.ts")).toMatch(/lignesDas2Apporteurs\(annee\)/);
  });
});

describe("DAS 2 commune", () => {
  it("regroupe par bénéficiaire, avoirs déduits ; seuil strict à 1 200 €", () => {
    const lignes = regrouperRelevesPayes([
      {
        beneficiaireId: "f1",
        flux: "formateur",
        beneficiaire: "Ada",
        siret: "12345678900011",
        adresse: null,
        totalTtcCents: 70_000,
      },
      {
        beneficiaireId: "f1",
        flux: "formateur",
        beneficiaire: "Ada",
        siret: "12345678900011",
        adresse: null,
        totalTtcCents: 70_000,
      },
      {
        beneficiaireId: "f1",
        flux: "formateur",
        beneficiaire: "Ada",
        siret: "12345678900011",
        adresse: null,
        totalTtcCents: -17_500,
      },
      {
        beneficiaireId: "f2",
        flux: "formateur",
        beneficiaire: "Bob",
        siret: null,
        adresse: null,
        totalTtcCents: 120_000,
      },
    ]);
    expect(lignes.map((l) => [l.beneficiaire, l.totalCents, l.pieces, l.siren])).toEqual([
      ["Ada", 122_500, 3, "123456789"],
      ["Bob", 120_000, 1, null],
    ]);
    const csv = construireDas2Commune(2026, [
      ...lignes,
      {
        flux: "apporteur",
        beneficiaire: "Zoé",
        denomination: "ZC",
        siren: "987654321",
        siret: null,
        adresse: "1 rue; A",
        totalCents: 300_000,
        pieces: 2,
      },
    ]);
    const rangs = csv.replace("﻿", "").trim().split("\r\n");
    expect(rangs[0]).toBe(
      "annee;flux;beneficiaire;denomination;siren;siret;adresse;montant_verse_eur;nombre_pieces;a_declarer",
    );
    expect(rangs.slice(1)).toEqual([
      '2026;apporteur;Zoé;ZC;987654321;;"1 rue; A";3000,00;2;oui',
      "2026;formateur;Ada;;123456789;12345678900011;;1225,00;3;oui",
      "2026;formateur;Bob;;;;;1200,00;1;non",
    ]);
    expect(csv.startsWith("﻿")).toBe(true);
  });
});

describe("E-M8 : l'échéance d'un apporteur et le versement mensuel", () => {
  const maintenant = new Date("2027-01-12T09:00:00Z");

  it("sans échéance figée : la même échéance que l'écran des commissions", async () => {
    h.mensuel = false;
    const [v] = await lireVirementsSortants(maintenant, () => null);
    const attendue = etatEcheances(
      new Date("2027-01-11T09:00:00Z"),
      maintenant,
      new Date("2027-01-08T09:00:00Z"),
    ).echeance;
    expect(v?.echeance).toBe(jourParis(attendue));
    expect(v?.couleur).not.toBe("sans_echeance");
  });

  it("mensuel allumé : les apporteurs ne sont plus proposés ici", async () => {
    h.mensuel = true;
    expect(await lireVirementsSortants(maintenant, () => null)).toEqual([]);
  });
});
