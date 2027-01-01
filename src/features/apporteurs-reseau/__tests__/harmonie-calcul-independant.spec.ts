/**
 * Harmonie de l'argent : le calcul du site comparé à un calcul INDÉPENDANT, écrit ici en entiers exacts
 * (BigInt), sur de nombreux prix, quantités et répartitions de ventes. Montants de primes INVENTÉS.
 */
import { describe, expect, it } from "vitest";

import { commissionPourPrixConserve, partDuParrain } from "../ajustement";
import { cibleEtatFinal } from "../avoir-client";
import { compterParApporteur, type JourneeLue } from "../challenge-constat";
import { palierDu, type Palier } from "../challenge-paliers";
import { fenetreIndividuelle, type ReglesFenetre } from "../challenge-regles";
import { pourquoiMontantConsole, pourquoiMontantEspace } from "../pourquoi-montant";
import {
  calculerCommissionJourneeIa,
  calculerCommissionSelonGrille,
  calculerCommissionSelonGrilleAvecRegle,
  GRILLE_DE_LA_VERSION,
  partParrainage,
  type ActiviteCommission,
  type GrilleCommission,
} from "../regles";
import { moisDuPaiement } from "../versement-mensuel-regles";

/** a × b ÷ c, au centime le plus proche, la moitié vers le haut. En entiers exacts. */
const exact = (a: number, b: number, c: number): number =>
  Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));

/** Générateur à graine fixe : un échec se rejoue à l'identique. */
function hasard(graine: number) {
  let s = graine >>> 0;
  return (n: number) => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return s % n;
  };
}

/** La grille publique, recopiée du contrat (prix public et forfait d'une unité, en centimes). */
const FORFAITS: Array<[string, number, number]> = [
  ["formation-generale-4h", 120_000, 25_000],
  ["formation-generale-1j", 190_000, 50_000],
  ["formation-generale-2j", 360_000, 100_000],
  ["formation-metier-1j", 190_000, 50_000],
  ["formation-metier-2j", 360_000, 100_000],
  ["formation-secteur-1j", 220_000, 50_000],
  ["formation-secteur-2j", 390_000, 100_000],
];
const LONGUES: Array<[string, number]> = [
  ["formation-generale-3j-plus", 190_000],
  ["formation-metier-3j-plus", 190_000],
  ["formation-secteur-3j-plus", 220_000],
];
const GRILLES: GrilleCommission[] = ["v2", "v3"];

const montant = (c: { statut: string; montantCents?: number }): number | string =>
  c.statut === "calculee" ? c.montantCents! : c.statut;

/** Plein tarif, un centime autour, remises, au-dessus du public, nul, puis des prix au hasard. */
function prix(reference: number, tirer: (n: number) => number): number[] {
  const fixes = [0, 1, reference - 1, reference, reference + 1, reference * 2];
  const remises = [5, 10, 15, 20, 33, 50].map((r) => Math.round((reference * (100 - r)) / 100));
  return [...fixes, ...remises, ...Array.from({ length: 60 }, () => tirer(reference * 2))];
}

describe("commissions : le site et un calcul indépendant", () => {
  it("Journée IA : 1 à 12 unités, tous prix ; même montant au calcul et après un remboursement", () => {
    const tirer = hasard(1);
    let n = 0;
    for (let q = 1; q <= 12; q += 1)
      for (const ht of prix(149_000 * q, tirer)) {
        const attendu = Math.min(50_000 * q, exact(50_000, ht, 149_000));
        const lignes = [{ offreCode: "journee-ia", quantite: q, prixUnitaireHtCents: 1 }];
        const c = calculerCommissionJourneeIa({ activite: "audit", lignes, netHtCents: ht });
        expect(montant(c), `q=${q} ht=${ht}`).toBe(attendu);
        const ligne = {
          activite: "audit",
          palier: "journee-ia",
          prixPublicHtCents: 149_000 * q,
          grille: "v3" as const,
          montantCents: 50_000 * q,
        };
        expect(commissionPourPrixConserve(ligne, ht)).toBe(attendu);
        expect(cibleEtatFinal(ligne, ht, 149_000 * q * 2)).toBe(attendu);
        n += 1;
      }
    expect(n).toBeGreaterThan(800);
  });

  it("formations courtes : chaque palier, chaque grille, 1 à 6 sessions", () => {
    const tirer = hasard(2);
    for (const grille of GRILLES)
      for (const [palier, public_, forfait] of FORFAITS)
        for (let q = 1; q <= 6; q += 1)
          for (const ht of prix(public_ * q, tirer)) {
            const attendu = Math.min(forfait * q, exact(forfait, ht, public_));
            const e = { activite: "formation" as const, factureHtCents: ht, palier, quantite: q };
            expect(montant(calculerCommissionSelonGrille({ ...e, grille }))).toBe(attendu);
            const ligne = {
              activite: "formation",
              palier,
              prixPublicHtCents: public_ * q,
              grille,
              montantCents: forfait * q,
            };
            expect(commissionPourPrixConserve(ligne, ht)).toBe(attendu);
            expect(cibleEtatFinal(ligne, ht, public_ * q * 2)).toBe(attendu);
          }
  });

  it("formations longues : plafond par session en grille v3, sans plafond en v2", () => {
    const tirer = hasard(3);
    for (const [palier, jour] of LONGUES)
      for (let journees = 3; journees <= 12; journees += 1)
        for (const sessions of [1, 2, 3]) {
          if (journees < 3 * sessions) continue;
          for (const ht of prix(jour * journees, tirer)) {
            const e = {
              activite: "formation" as const,
              factureHtCents: ht,
              quantite: journees,
              palier: sessions > 1 ? `${palier}-${sessions}s` : palier,
            };
            const plein = { v2: 50_000 * journees, v3: 100_000 * sessions };
            for (const grille of GRILLES) {
              const c = calculerCommissionSelonGrille({ ...e, grille });
              const attendu = Math.min(plein[grille], exact(plein[grille], ht, jour * journees));
              expect(montant(c), `${grille} ${e.palier} ${ht}`).toBe(attendu);
              if (c.statut !== "calculee") continue;
              const ligne = {
                activite: "formation",
                palier: c.palier,
                prixPublicHtCents: c.prixPublicCents,
                grille,
                montantCents: plein[grille],
              };
              expect(commissionPourPrixConserve(ligne, ht)).toBe(attendu);
            }
          }
        }
  });

  it("pourcentages : audit 30 %, mise en place 15 %, site 15 % (v3) ; coaching et conférence selon la grille", () => {
    const tirer = hasard(4);
    const apres = new Date("2027-01-15T10:00:00Z");
    for (const ht of prix(1_000_000, tirer)) {
      const calc = (activite: ActiviteCommission, grille: GrilleCommission, signeeAt = apres) =>
        montant(calculerCommissionSelonGrille({ activite, factureHtCents: ht, signeeAt, grille }));
      for (const g of GRILLES) {
        expect(calc("audit", g)).toBe(exact(ht, 30, 100));
        expect(calc("implementation", g)).toBe(exact(ht, 15, 100));
      }
      expect(calc("site_web", "v3")).toBe(exact(ht, 15, 100));
      expect(calc("site_web", "v2")).toBe("aucune");
      expect(calc("un_a_un", "v3")).toBe("aucune");
      expect(calc("un_a_un", "v2")).toBe(exact(ht, 30, 100));
      expect(calc("conference", "v3")).toBe("aucune");
      expect(calc("conference", "v2")).toBe(Math.min(50_000, ht));
    }
  });

  it("chaque version de contrat connue a sa grille, et aucune autre n'est devinée", () => {
    expect(Object.entries(GRILLE_DE_LA_VERSION).map(([v, g]) => `${v}=${g}`)).toEqual([
      "2.3=v2",
      "2.4=v2",
      "2.5=v2",
      "2.6=v2",
      "2.8=v3",
      "2.9=v3",
      "2.10=v3",
      "2.11=v3",
      "2.12=v3",
      "2.13=v3",
    ]);
  });

  it("parrain : 10 % de la commission du filleul, même arrondi à la création et après un remboursement", () => {
    const signe = new Date("2026-08-31T10:00:00Z");
    const part = (c: number, le: string) =>
      partParrainage({
        commissionFilleulCents: c,
        filleulSigneAt: signe,
        commandeSigneeAt: new Date(le),
      });
    for (let c = 0; c <= 60_000; c += 7) {
      expect(part(c, "2027-01-10T10:00:00Z")).toBe(exact(c, 10, 100));
      expect(partDuParrain(c)).toBe(exact(c, 10, 100));
    }
    // Six mois depuis le 31 août : le 28 février, à la même heure, compris.
    expect(part(50_000, "2027-02-28T10:00:00Z")).toBe(5_000);
    expect(part(50_000, "2027-02-28T10:00:01Z")).toBe(0);
    expect(part(50_000, "2026-08-31T09:59:59Z")).toBe(0);
  });

  it("le mois d'un paiement se lit à l'heure de Paris, hiver comme été", () => {
    for (const [instant, mois] of [
      ["2027-01-31T22:59:59Z", "2027-01"],
      ["2027-01-31T23:00:00Z", "2027-02"],
      ["2027-06-30T21:59:59Z", "2027-06"],
      ["2027-06-30T22:00:00Z", "2027-07"],
      ["2027-12-31T23:00:00Z", "2028-01"],
    ] as const)
      expect(moisDuPaiement(new Date(instant)), instant).toBe(mois);
  });

  it("« Pourquoi ce montant ? » recopie le montant enregistré, en console comme dans l'espace", () => {
    const tirer = hasard(5);
    for (const [palier, public_] of FORFAITS)
      for (const ht of prix(public_, tirer)) {
        const r = calculerCommissionSelonGrilleAvecRegle({
          activite: "formation",
          factureHtCents: ht,
          palier,
          grille: "v3",
        });
        if (r.calcul.statut !== "calculee") throw new Error("calcul attendu");
        const c = {
          activite: "formation",
          palier,
          parrainage: false,
          statut: "due",
          factureHtCents: ht,
          prixPublicHtCents: public_,
          montantCents: r.calcul.montantCents,
          regleAppliquee: r.regle,
          versionContrat: "2.13",
          numeroCommande: "F",
          paiementIntegralLe: null,
          motifNul: null,
          litigeDepuis: null,
          litigeMotif: null,
          origineDenomination: null,
          autofactureNumero: null,
          autofactureEmiseLe: null,
          autofactureAttenteMotif: null,
          avoirNumero: null,
          verseeLe: null,
          virementIbanFin4: null,
        } as const;
        expect(pourquoiMontantConsole(c)?.montantCents).toBe(r.calcul.montantCents);
        expect(pourquoiMontantEspace(c)?.montantCents).toBe(r.calcul.montantCents);
        expect(r.regle).toBe(ht < public_ ? "prorata_remise" : "forfait_palier");
      }
  });

  // Écart connu, de libellé seulement : le montant est juste, son explication n'est pas enregistrée.
  it.fails(
    "une formation de 3 jours ou plus enregistre sa règle, quelle que soit la grille",
    () => {
      for (const grille of GRILLES)
        expect(
          calculerCommissionSelonGrilleAvecRegle({
            activite: "formation",
            factureHtCents: 570_000,
            palier: "formation-generale-3j-plus",
            quantite: 3,
            grille,
          }).regle,
          grille,
        ).not.toBeNull();
    },
  );
});

// ── Primes ───────────────────────────────────────────────────────────────────────────────────

const MINIMUM = 90_000;
const NIVEAUX: Palier[] = [
  [1, 1, 11_100],
  [2, 2, 22_200],
  [3, 3, 33_300],
  [4, 4, 44_400],
].map(([marche, seuil, montantHtCents]) => ({
  marche: marche!,
  seuil: seuil!,
  montantHtCents: montantHtCents!,
}));

const plus = (jour: string, n: number): string =>
  new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

interface Vente {
  jour: string;
  paye: string | null;
  unites: number;
  net: number;
  propre: boolean;
  axion: boolean;
  formation: boolean;
}

describe("primes : le compte du site et un compte indépendant", () => {
  const regles: ReglesFenetre = {
    debutLe: "2031-01-01",
    finLe: "2032-04-30",
    paiementJusquAu: "2032-06-14",
    dureeIndividuelleJours: 120,
    departAuPlusTotLe: "2031-01-01",
    entrantsJusquAu: "2031-12-31",
  };

  it("4 000 répartitions : période de chacun, prix minimum, unités, dates, exclusions", () => {
    const tirer = hasard(6);
    let primees = 0;
    for (let essai = 0; essai < 4_000; essai += 1) {
      const signe = plus("2030-11-15", tirer(440));
      const depart = signe > "2031-01-01" ? signe : "2031-01-01";
      const fin = plus(depart, 120);
      const limite = plus(fin, 45);
      const ouvert = signe <= "2031-12-31";
      const ventes: Vente[] = Array.from({ length: tirer(9) }, () => {
        const jour = plus(depart, [0, 120, 121, -1][tirer(12)] ?? tirer(135));
        const unites = 1 + (tirer(4) === 0 ? tirer(4) : 0);
        const parUnite = [MINIMUM, MINIMUM - 1, MINIMUM + 1, 0][tirer(8)] ?? 80_000 + tirer(70_000);
        return {
          jour,
          paye: tirer(10) === 0 ? null : ([limite, plus(limite, 1)][tirer(8)] ?? plus(jour, 5)),
          unites,
          // Un centime de moins sur la commande suffit à l'écarter.
          net: parUnite * unites - (tirer(6) === 0 ? 1 : 0),
          propre: tirer(12) === 0,
          axion: tirer(12) === 0,
          formation: tirer(10) === 0,
        };
      });
      // Le compte indépendant, écrit depuis le règlement.
      const attendu = ventes
        .filter((v) => ouvert && !v.propre && !v.axion && !v.formation)
        .filter((v) => v.jour >= depart && v.jour <= fin)
        .filter((v) => v.paye !== null && v.paye <= limite)
        .filter((v) => v.net >= MINIMUM * v.unites)
        .reduce((n, v) => n + v.unites, 0);
      const du = 11_100 * Math.min(4, attendu);

      const lues: JourneeLue[] = ventes.map((v, i) => ({
        apporteurId: "a",
        factureId: `f${i}`,
        numero: `F${i}`,
        jourFacture: v.jour,
        journees: v.unites,
        journeesDevis: v.unites,
        payeeIntegralementLe: v.paye,
        netHtCents: v.net,
        netJourneesCents: v.net,
        autoAchat: v.propre,
        origineAxion: v.axion,
        ...(v.formation ? { produit: "formation" as const } : {}),
      }));
      const r = compterParApporteur(lues, {
        debutLe: regles.debutLe,
        finLe: regles.finLe,
        paiementJusquAu: regles.paiementJusquAu,
        seuil: 1,
        prixMinimumCents: MINIMUM,
        excluAutoAchat: true,
        excluVentesAxion: true,
        fenetres: new Map([["a", fenetreIndividuelle(regles, signe)]]),
      }).get("a");
      const trace = JSON.stringify({ essai, signe, ventes });
      expect(r?.nbJournees ?? 0, trace).toBe(attendu);
      expect(r ? (palierDu(NIVEAUX, r)?.palier.montantHtCents ?? 0) : 0, trace).toBe(du);
      if (du > 0) primees += 1;
    }
    expect(primees).toBeGreaterThan(1_500);
  });
});
