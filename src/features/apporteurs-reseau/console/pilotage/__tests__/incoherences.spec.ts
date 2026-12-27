import { describe, expect, it } from "vitest";

import { ACTIVITE_PRIME_CHALLENGE } from "../../../prime-challenge";

import {
  calculerIncoherences,
  REGLES_INCOHERENCE,
  type CommissionControle,
  type DossierControle,
} from "../incoherences";

const le = new Date("2027-01-10T10:00:00Z");
const apres = new Date("2027-03-10T10:00:00Z");
const tard = new Date("2027-04-10T10:00:00Z");
const dossier = (id: string, d: Partial<DossierControle> = {}): DossierControle => ({
  id,
  statut: "signe",
  signeParApporteurAt: le,
  signeParSocieteAt: le,
  resilieAt: null,
  effaceLe: null,
  ...d,
});
const commission = (
  apporteurId: string,
  c: Partial<CommissionControle> = {},
): CommissionControle => ({
  apporteurId,
  factureId: "facture",
  activite: "formation",
  palier: null,
  statut: "versee",
  montantCents: 500,
  autofactureNumero: "A-1",
  parrainage: false,
  commandeSigneeAt: le,
  couverteJusquAt: null,
  ...c,
});
const connues = new Set(["facture"]);

describe("contrôle d'incohérences", () => {
  it("jeu propre : aucun écart, cas légitimes compris", () => {
    expect(
      calculerIncoherences({
        dossiers: [
          dossier("a"),
          dossier("en-cours", {
            statut: "dossier_en_cours",
            signeParApporteurAt: null,
            signeParSocieteAt: null,
          }),
          dossier("fini", { statut: "resilie", resilieAt: apres }),
          dossier("vide", {
            effaceLe: apres,
            signeParApporteurAt: null,
            signeParSocieteAt: null,
          }),
        ],
        commissions: [
          commission("a"),
          commission("a", { montantCents: 0, autofactureNumero: null }),
          commission("a", { activite: ACTIVITE_PRIME_CHALLENGE, factureId: "sans", statut: "due" }),
          commission("a", { activite: "reprise", factureId: "sans", statut: "reprise" }),
          commission("a", { palier: "complement-de:x", factureId: "sans" }),
          commission("a", { statut: "annulee", factureId: "sans" }),
          commission("fini", { statut: "due" }),
          // Contrat fini : commande encore couverte, part de parrain, prime.
          commission("fini", { statut: "due", commandeSigneeAt: tard, couverteJusquAt: tard }),
          commission("fini", { statut: "due", commandeSigneeAt: tard, parrainage: true }),
          commission("fini", {
            statut: "due",
            commandeSigneeAt: tard,
            activite: ACTIVITE_PRIME_CHALLENGE,
          }),
          // Dossier effacé : vidé exprès.
          commission("vide", { autofactureNumero: null }),
        ],
        facturesConnues: connues,
        ventes: [{ apporteurId: "a", payeeAt: le, htCents: 100 }],
      }),
    ).toEqual([]);
  });

  it("jeu piégé : chaque écart est trouvé, une fois", () => {
    const trouves = calculerIncoherences({
      dossiers: [
        dossier("sans-date", { signeParSocieteAt: null }),
        dossier("sans-signature", { signeParApporteurAt: null }),
        dossier("actif", { statut: "a_completer", signeParSocieteAt: null }),
        dossier("sans-facture"),
        dossier("sans-autofacture"),
        dossier("resilie", { statut: "resilie", resilieAt: le }),
      ],
      commissions: [
        commission("fantome"),
        commission("sans-facture", { factureId: "introuvable" }),
        commission("sans-autofacture", { autofactureNumero: null }),
        commission("resilie", { statut: "due", commandeSigneeAt: apres, couverteJusquAt: le }),
      ],
      facturesConnues: connues,
      ventes: [{ apporteurId: "actif", payeeAt: le, htCents: 100 }],
    });
    expect(trouves).toEqual([
      { regle: "signe-sans-date", apporteurId: "sans-date" },
      { regle: "contresigne-sans-signature", apporteurId: "sans-signature" },
      { regle: "actif-sans-contrat", apporteurId: "actif" },
      { regle: "commission-sans-apporteur", apporteurId: "fantome" },
      { regle: "commission-sans-facture", apporteurId: "sans-facture" },
      { regle: "versee-sans-autofacture", apporteurId: "sans-autofacture" },
      { regle: "resilie-commission-ouverte", apporteurId: "resilie" },
    ]);
    expect(new Set(trouves.map((t) => t.regle)).size).toBe(Object.keys(REGLES_INCOHERENCE).length);
  });
});
