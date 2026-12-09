import { describe, expect, it } from "vitest";

import { computeTotauxFacture } from "../legal/tva";
import {
  choixCanoniqueDepuisOffre,
  FormuleNonProposeeError,
  montantsDevis,
  SelectionIncompleteError,
} from "./montants-devis";
import { sha256Choix } from "./offre-calculs";
import type { OffreDevisV1 } from "./offre-devis";
import { offreFictive } from "./offre-fixtures.spec-util";

/** Un devis à la VRAIE forme (model Devis : lignes Json + montantTotalHtCents). */
const lignesActuelles = [
  { designation: "Audit", quantite: 2, prixUnitaireHtCents: 777, tauxTvaPercent: 20 },
  { designation: "Conseil", quantite: 1, prixUnitaireHtCents: 1000 },
];
const montantActuel = computeTotauxFacture(lignesActuelles, "assujetti").totalHtCents;

describe("montantsDevis", () => {
  it("offre NULL : égal au calcul actuel (computeTotauxFacture), lignes inchangées", () => {
    const r = montantsDevis({
      offre: null,
      lignes: lignesActuelles,
      montantTotalHtCents: montantActuel,
    });
    expect(r.lignes).toEqual(lignesActuelles);
    expect(r.montantTotalHtCents).toBe(montantActuel);
    expect(r.montantTotalHtCents).toBe(computeTotauxFacture(r.lignes, "assujetti").totalHtCents);
  });
  it("une formule : partie ponctuelle, lignes à la forme du devis", () => {
    const o = { ...offreFictive(), formulesProposees: ["achat" as const] };
    const r = montantsDevis({ offre: o, lignes: [], montantTotalHtCents: 0 });
    expect(r.montantTotalHtCents).toBe(120000);
    expect(r.lignes).toHaveLength(2);
    expect(r.lignes[0]).toEqual({
      designation: "Ligne A",
      quantite: 1,
      prixUnitaireHtCents: 100000,
      tauxTvaPercent: 20,
    });
    expect(computeTotauxFacture(r.lignes, "assujetti").totalHtCents).toBe(r.montantTotalHtCents);
  });
  it("deux formules : vide et 0 jusqu'au choix", () => {
    const r = montantsDevis({
      offre: offreFictive(),
      lignes: lignesActuelles,
      montantTotalHtCents: montantActuel,
    });
    expect(r).toEqual({ lignes: [], montantTotalHtCents: 0 });
  });
  it("deux formules, choix fait : la formule choisie", () => {
    const r = montantsDevis({
      offre: offreFictive(),
      lignes: [],
      montantTotalHtCents: 0,
      choix: { formule: "abonnement", automatisationsRetenues: [] },
    });
    expect(r.montantTotalHtCents).toBe(30000);
  });
  it("sélection incomplète : erreur typée, pas de repli silencieux", () => {
    const o = offreFictive();
    const a = o.automatisations[0]!;
    const offre = {
      ...o,
      automatisations: [
        { ...a, code: "a", dependDe: ["b"] },
        { ...a, code: "b", dependDe: [] },
      ],
    };
    const appel = () =>
      montantsDevis({
        offre,
        lignes: [],
        montantTotalHtCents: 0,
        choix: { formule: "achat", automatisationsRetenues: ["a"] },
      });
    expect(appel).toThrow(SelectionIncompleteError);
    try {
      appel();
    } catch (e) {
      expect((e as SelectionIncompleteError).manquantes).toEqual(["b"]);
    }
  });
  it("formule choisie non proposée : erreur typée (abonnement seul + choix achat)", () => {
    const o = { ...offreFictive(), formulesProposees: ["abonnement" as const] };
    expect(() =>
      montantsDevis({
        offre: o,
        lignes: [],
        montantTotalHtCents: 0,
        choix: { formule: "achat", automatisationsRetenues: [] },
      }),
    ).toThrow(FormuleNonProposeeError);
  });
  it("formule proposée mais bloc de prix absent : erreur typée", () => {
    const o = { ...offreFictive(), achat: undefined };
    expect(() =>
      montantsDevis({
        offre: o,
        lignes: [],
        montantTotalHtCents: 0,
        choix: { formule: "achat", automatisationsRetenues: [] },
      }),
    ).toThrow(FormuleNonProposeeError);
  });
});

describe("relecture du lot 1 — total borné et choix empreinté sur le facturé", () => {
  it("total au-delà de CENTS_MAX : refus, pas de dépassement silencieux de l'Int 32 bits", () => {
    const o = offreFictive();
    const gros = {
      ...o,
      formulesProposees: ["achat" as const],
      achat: {
        ...o.achat!,
        lignes: [{ libelle: "Gros", quantite: 1000, prixHtCents: 2_000_000_000, tauxTvaBps: 2000 }],
      },
    };
    expect(() => montantsDevis({ offre: gros, lignes: [], montantTotalHtCents: 0 })).toThrow(
      RangeError,
    );
  });
  const base = {
    devisNumero: "N-1",
    offreSha256: "x",
    formule: "achat" as const,
    maintenanceRetenue: false,
    periodiciteMois: null,
  };
  it("une automatisation OBLIGATOIRE est dans le choix empreinté même si la saisie l'omet", () => {
    const o = offreFictive();
    const offre = {
      ...o,
      automatisations: [{ ...o.automatisations[0]!, facultative: false }],
    };
    const c = choixCanoniqueDepuisOffre(offre, { ...base, automatisationsRetenues: [] });
    expect(c.automatisationsRetenues).toEqual(["auto1"]);
    const explicite = choixCanoniqueDepuisOffre(offre, {
      ...base,
      automatisationsRetenues: ["auto1"],
    });
    expect(sha256Choix(c)).toBe(sha256Choix(explicite));
  });
  it("même liste facturée, saisies brutes différentes (inconnue refusée) : sélection incomplète", () => {
    const o = offreFictive();
    expect(() =>
      choixCanoniqueDepuisOffre(o, { ...base, automatisationsRetenues: ["fantome"] }),
    ).toThrow(SelectionIncompleteError);
  });
});

describe("montantsDevis : déduction conditionnelle de la Journée IA (CGV art. 47.7)", () => {
  const J = "11111111-1111-4111-8111-111111111111";
  const offreD = {
    v: 1,
    client: "professionnel",
    formulesProposees: ["achat", "abonnement"],
    automatisations: [
      {
        code: "A1",
        libelle: "Auto 1",
        facultative: true,
        dependDe: [],
        prixHtCents: 200_000,
        tauxTvaBps: 2000,
        modeIA: "client_direct",
      },
    ],
    achat: {
      lignes: [{ libelle: "Mise en place", quantite: 1, prixHtCents: 400_000, tauxTvaBps: 2000 }],
      phases: [],
      hebergement: "client",
      maintenance: {
        regle: "facultative",
        moisOfferts: 0,
        mensuelHtCents: 90_000,
        periodesMois: [1],
      },
    },
    abonnement: {
      miseEnServiceLignes: [
        { libelle: "Mise en service", quantite: 1, prixHtCents: 150_000, tauxTvaBps: 2000 },
      ],
      mensuelCatalogueHtCents: 80_000,
    },
  } as unknown as OffreDevisV1;
  const deduction = {
    journeeDevisId: J,
    montantCents: 149_000,
    seuilCents: 500_000,
    designation: "Déduction Journée IA",
  };

  it("achat au-dessus du seuil : ligne négative typée, total réduit, jamais la maintenance dans la base", () => {
    const m = montantsDevis({
      offre: offreD,
      lignes: [],
      montantTotalHtCents: 0,
      choix: { formule: "achat", automatisationsRetenues: ["A1"] },
      deduction,
    });
    expect(m.deductionAppliquee).toBe(true);
    expect(m.montantTotalHtCents).toBe(600_000 - 149_000);
    expect(m.lignes.at(-1)).toMatchObject({
      type: "deduction_journee_ia",
      prixUnitaireHtCents: -149_000,
      journeeDevisId: J,
      tauxTvaPercent: 20,
    });
  });
  it("abonnement sous le seuil : aucune déduction, total inchangé", () => {
    const m = montantsDevis({
      offre: offreD,
      lignes: [],
      montantTotalHtCents: 0,
      choix: { formule: "abonnement", automatisationsRetenues: [] },
      deduction,
    });
    expect(m.deductionAppliquee).toBe(false);
    expect(m.montantTotalHtCents).toBe(150_000);
    expect(m.lignes.some((l) => l.type === "deduction_journee_ia")).toBe(false);
  });
  it("pile au seuil : appliquée", () => {
    const m = montantsDevis({
      offre: offreD,
      lignes: [],
      montantTotalHtCents: 0,
      choix: { formule: "achat", automatisationsRetenues: ["A1"] },
      deduction: { ...deduction, seuilCents: 600_000 },
    });
    expect(m.deductionAppliquee).toBe(true);
  });
  it("sans `deduction` : comportement inchangé, pas de champ `deductionAppliquee`", () => {
    const m = montantsDevis({
      offre: offreD,
      lignes: [],
      montantTotalHtCents: 0,
      choix: { formule: "achat", automatisationsRetenues: ["A1"] },
    });
    expect(m).not.toHaveProperty("deductionAppliquee");
    expect(m.montantTotalHtCents).toBe(600_000);
  });
  it("TVA mixte sur la mise en place : la déduction ne s'applique pas", () => {
    const mixte = {
      ...offreD,
      automatisations: [{ ...offreD.automatisations[0]!, tauxTvaBps: 1000 }],
    } as unknown as OffreDevisV1;
    const m = montantsDevis({
      offre: mixte,
      lignes: [],
      montantTotalHtCents: 0,
      choix: { formule: "achat", automatisationsRetenues: ["A1"] },
      deduction,
    });
    expect(m.deductionAppliquee).toBe(false);
  });
});
