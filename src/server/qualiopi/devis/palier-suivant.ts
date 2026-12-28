/**
 * Palier d'échéancier SUIVANT à facturer sur un devis à formules — PUR.
 *
 * Réutilise `echeancierPhases` (offre-calculs) : le montant d'un palier est celui que
 * le devis imprime — floor(total × % / 100), le DERNIER palier absorbant le reste. Rien
 * n'est recalculé ici. Le palier suivant est le rang qui suit le nombre de factures
 * déjà émises (annulées exclues par l'appelant) : un palier facturé puis annulé se
 * représente donc de lui-même.
 */
import { z } from "zod";

import {
  factureEteinteSansPaiement,
  type FactureEteinteInput,
} from "@/server/qualiopi/financements/facture-vivante";

import { echeancierPhases } from "./offre-calculs";
import { offreDevisV1, type Formule } from "./offre-devis";

export interface PalierSuivant {
  readonly rang: number;
  readonly libelle: string;
  readonly pourcentage: number;
  /** Dernier palier : il se facture comme SOLDE (les acomptes précédents sont déduits). */
  readonly estSolde: boolean;
  readonly montantHtCents: number;
  /** Nombre de paliers de l'échéancier. */
  readonly nbPaliers: number;
}

export type LecturePalier =
  | { readonly ok: true; readonly palier: PalierSuivant | null }
  | { readonly ok: false; readonly motif: string };

/**
 * @param offre              Json de `Devis.offre` (revalidé ici : jamais fait confiance au Json brut).
 * @param formuleRetenue     `Devis.formuleRetenue`.
 * @param totalHtCents       Total HT du devis tel que la FACTURATION le compte (Σ round(q × prix)).
 * @param nbFacturesEmises   Factures du devis non annulées, hors avoirs.
 * @returns `palier: null` quand tous les paliers sont déjà facturés.
 */
export function lirePalierSuivant(input: {
  offre: unknown;
  formuleRetenue: string | null;
  totalHtCents: number;
  nbFacturesEmises: number;
}): LecturePalier {
  const offre = offreDevisV1.safeParse(input.offre);
  if (!offre.success) return { ok: false, motif: "Offre du devis illisible." };
  const f = input.formuleRetenue as Formule | null;
  if (f !== "achat" && f !== "abonnement") {
    return { ok: false, motif: "Aucune formule retenue sur ce devis." };
  }
  const bloc = f === "achat" ? offre.data.achat : offre.data.abonnement;
  if (bloc === undefined || !offre.data.formulesProposees.includes(f)) {
    return { ok: false, motif: "Formule retenue absente de l'offre." };
  }
  const lignes =
    f === "achat" ? offre.data.achat?.lignes : offre.data.abonnement?.miseEnServiceLignes;
  const taux = [
    ...(lignes ?? []).map((l) => l.tauxTvaBps),
    ...offre.data.automatisations.map((a) => a.tauxTvaBps),
  ];
  let echeancier;
  try {
    echeancier = echeancierPhases(input.totalHtCents, bloc.phases, taux);
  } catch (err) {
    return { ok: false, motif: err instanceof Error ? err.message : "Échéancier invalide." };
  }
  const index = input.nbFacturesEmises;
  if (index >= echeancier.length) return { ok: true, palier: null };
  const triees = [...bloc.phases].sort((a, b) => a.rang - b.rang);
  const phase = triees[index]!;
  const palier = echeancier[index]!;
  return {
    ok: true,
    palier: {
      rang: palier.rang,
      libelle: palier.libelle,
      pourcentage: phase.pourcentage,
      estSolde: index === echeancier.length - 1,
      montantHtCents: palier.montantHtCents,
      nbPaliers: echeancier.length,
    },
  };
}

/**
 * Échéancier rompu par une annulation : motif du refus, ou `null`. PUR.
 *
 * Ne regarde que les devis qui portent au moins une facture éteinte. Les factures comptées, dans
 * l'ordre d'émission, doivent alors être exactement les premiers paliers de l'échéancier (la
 * facture refaite reprend le montant de celle qu'elle remplace, et vient après les suivantes).
 *
 * La facture du dernier palier et les suivantes ne se comparent pas : ce sont des soldes, qui
 * reprennent aussi ce qu'un avoir partiel a libéré. Leur montant est borné par le total du devis
 * (`planifierFacturationDevis` déduit toutes les factures comptées).
 *
 * À montants de paliers égaux, l'absence du premier ne se voit pas : la facture restante tient sa
 * place et la suite de l'échéancier complète le total, sans rien facturer deux fois.
 *
 * Offre illisible : `null`, c'est `lirePalierSuivant` qui en donne la raison.
 *
 * @param factures Factures du devis non annulées, hors avoirs, triées par `createdAt` croissant.
 */
export function motifEcheancierRompu(input: {
  offre: unknown;
  formuleRetenue: string | null;
  totalHtCents: number;
  factures: ReadonlyArray<FactureEteinteInput & { numero: string }>;
}): string | null {
  const comptees = input.factures.filter((f) => !factureEteinteSansPaiement(f));
  if (comptees.length === input.factures.length) return null;
  const eur = (c: number): string => `${(c / 100).toFixed(2).replace(".", ",")} € HT`;
  for (const [i, f] of comptees.entries()) {
    const lecture = lirePalierSuivant({ ...input, nbFacturesEmises: i });
    if (!lecture.ok) return null;
    const p = lecture.palier;
    if (p === null || p.estSolde) return null;
    if (p.montantHtCents === f.montantHtCents) continue;
    const attendu = `ne correspond pas au palier ${p.rang}/${p.nbPaliers} de l'échéancier (${eur(p.montantHtCents)})`;
    // Sur une facture qui porte un geste commercial, l'avoir total est impossible.
    const consigne = f.avoirs?.some((a) => a.gesteCommercial === true && a.statut !== "annulee")
      ? "Cette facture porte un geste commercial : voyez le cas avec la comptabilité."
      : "Annulez aussi cette facture (avoir total), puis refacturez dans l'ordre de l'échéancier. Si elle est déjà encaissée, elle reste comptée : voyez le cas avec la comptabilité.";
    return `Facturation refusée : depuis l'annulation par avoir, la facture ${f.numero} (${eur(f.montantHtCents)}) ${attendu}. ${consigne}`;
  }
  return null;
}

const ligneMontant = z.object({ quantite: z.number().positive(), prixUnitaireHtCents: z.number() });

/**
 * Total HT des lignes d'un devis TEL QUE LA FACTURATION le compte (Σ round(q × prix),
 * comme `planifierFacturationDevis`). `null` si les lignes sont illisibles ou vides.
 */
export function totalHtLignesDevis(lignes: unknown): number | null {
  const p = z.array(ligneMontant).min(1).safeParse(lignes);
  if (!p.success) return null;
  return p.data.reduce((acc, l) => acc + Math.round(l.quantite * l.prixUnitaireHtCents), 0);
}
