/**
 * Réseau d'apporteurs — lecture du FIGÉ d'une commission pour « Pourquoi ce montant ? » (DS-24).
 *
 * Ne lit que des colonnes DÉJÀ enregistrées (commission, numéro de la facture client, date du
 * paiement intégral, virement déclaré) ; n'écrit rien, ne refait aucun montant. TOUJOURS filtrée
 * par apporteur : une commission d'un autre apporteur rend `null`, comme une commission absente.
 *
 * ⚠️ Appelée seulement depuis la fiche apporteur de la console, déjà gardée (`gardePage`).
 */
import { prisma } from "@/lib/prisma";

import { paiementsIntegrauxParFacture } from "./paiement-integral";
import type { CommissionFigee } from "./pourquoi-montant";

export async function lireCommissionFigee(
  commissionId: string,
  apporteurId: string,
): Promise<CommissionFigee | null> {
  const c = await prisma.commissionApporteur.findFirst({
    where: { id: commissionId, apporteurId },
    select: {
      activite: true,
      palier: true,
      parrainage: true,
      statut: true,
      factureId: true,
      factureHtCents: true,
      prixPublicHtCents: true,
      montantCents: true,
      regleAppliquee: true,
      versionContrat: true,
      litigeDepuis: true,
      litigeMotif: true,
      autofactureNumero: true,
      autofactureEmiseAt: true,
      autofactureAttenteMotif: true,
      avoirNumero: true,
      verseeAt: true,
      motifNul: { select: { motif: true } },
      presentation: { select: { denomination: true } },
    },
  });
  if (!c) return null;

  const [facture, paiements, virement] = await Promise.all([
    prisma.factureFormation.findUnique({ where: { id: c.factureId }, select: { numero: true } }),
    paiementsIntegrauxParFacture([c.factureId]),
    c.statut === "versee" && c.autofactureNumero && c.verseeAt
      ? prisma.apporteurVirementCompte.findFirst({
          where: {
            apporteurId,
            autofactureNumero: c.autofactureNumero,
            verseAt: c.verseeAt,
          },
          select: { ibanFin4: true },
        })
      : Promise.resolve(null),
  ]);

  return {
    activite: c.activite,
    palier: c.palier,
    parrainage: c.parrainage,
    statut: c.statut,
    factureHtCents: c.factureHtCents,
    prixPublicHtCents: c.prixPublicHtCents,
    montantCents: c.montantCents,
    regleAppliquee: c.regleAppliquee,
    versionContrat: c.versionContrat,
    numeroCommande: facture?.numero ?? null,
    paiementIntegralLe: paiements.get(c.factureId) ?? null,
    motifNul: c.motifNul?.motif ?? null,
    litigeDepuis: c.litigeDepuis,
    litigeMotif: c.litigeMotif,
    origineDenomination: c.presentation?.denomination ?? null,
    autofactureNumero: c.autofactureNumero,
    autofactureEmiseLe: c.autofactureEmiseAt,
    autofactureAttenteMotif: c.autofactureAttenteMotif,
    avoirNumero: c.avoirNumero,
    verseeLe: c.verseeAt,
    virementIbanFin4: virement?.ibanFin4 ?? null,
  };
}
