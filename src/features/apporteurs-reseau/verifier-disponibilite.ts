/**
 * Réseau d'apporteurs — « Vérifier une entreprise » : le calcul (V3-01).
 *
 * Trois réponses seulement, jamais la cause ni l'occupant. LECTURE SEULE : rien n'est écrit ici
 * (l'appelant enregistre, `verifications-enregistrees.ts`), rien
 * n'est envoyé, le registre public n'est pas consulté (sa durée varie d'une entreprise à l'autre).
 * Mêmes règles que la déclaration et « Bien reçu » : `occupation.ts`, demandes d'appel, file d'attente
 * (premier rang informé ou sur le point de l'être), fenêtre d'une demande venue d'une page, entreprise
 * déjà connue (`lireSignalements`), entreprise de l'apporteur lui-même.
 *
 * TOUTES les lectures partent à chaque appel, sans court-circuit, pour que la durée ne dise rien.
 */

import { prisma } from "@/lib/prisma";

import { estDuTitulaire, lireDemandesAppelOuvertes } from "./cloture-autre-declaration";
import {
  lireEtablissements,
  memePerimetre,
  signeAvant26,
  siretValide,
  type Etablissement,
} from "./etablissement-presentation";
import { lireFenetreDemandeDuSiret } from "./fenetre-page";
import { fenetreOuverteParUnAutre } from "./file-attente";
import {
  perimetreOccupeParPresentation,
  priseEnChargeSocieteOccupe,
  type DbSociete,
} from "./occupation";
import { optionAppelOccupe, type DbOptionAppel } from "./option-appel";
import { estEntrepriseDeLApporteur } from "./presentations";
import { optionsFenetre, presentationOccupe, versReservationProvisoire } from "./regle-attribution";
import { premierRangEnAttenteQuiSeraitInforme, refusBienRecu } from "./reponse-presentation";
import { lireReservations } from "./reservation-presentation";
import { lireSignalements, signalementDejaConnue } from "./signalements-presentation";
import type { Disponibilite } from "./verifications-enregistrees";

export type { Disponibilite };

/**
 * L'apporteur a-t-il lui-même une réservation ou une attribution en cours sur ce périmètre ?
 * « refusable » : sa déclaration attend « Bien reçu » et la console le refuserait (art. 3.5 : une
 * plus ancienne, ou un premier rang, passe avant lui) : pour lui, l'entreprise n'est pas acquise.
 */
async function aLuiParPresentation(
  apporteurId: string,
  moi: Etablissement,
  siren: string,
  maintenant: Date,
): Promise<"oui" | "non" | "refusable"> {
  const siennes = await prisma.presentationEntreprise.findMany({
    where: { apporteurId, siren, statut: { in: ["reservee", "confirmee"] } },
    select: {
      id: true,
      statut: true,
      protegeeJusquAt: true,
      recueAt: true,
      contactEnvoyeAt: true,
    },
  });
  const ids = siennes.map((p) => p.id);
  const [etabs, reservations] = await Promise.all([lireEtablissements(ids), lireReservations(ids)]);
  const miennes = siennes.filter(
    (p) =>
      memePerimetre(moi, etabs.get(p.id)!) &&
      presentationOccupe(
        p,
        maintenant,
        versReservationProvisoire(p.recueAt, reservations.get(p.id)),
      ),
  );
  if (miennes.length === 0) return "non";
  // Déjà reçue (confirmée, ou « Bien reçu » parti) : acquise.
  if (miennes.some((p) => p.statut === "confirmee" || p.contactEnvoyeAt)) return "oui";
  const refus = await Promise.all(miennes.map((p) => refusBienRecu(prisma, p.id, maintenant)));
  return refus.every(Boolean) ? "refusable" : "oui";
}

/**
 * Occupé par un autre ou par la Société. Demande venue d'une page (E9b), comme à la déclaration : ce
 * que la Société enregistre après la transmission n'est pas opposable à cet apporteur.
 */
async function occupeParAutrui(
  apporteurId: string,
  perimetre: { siren: string; siret: string; entreprise: boolean },
  fenetre: { ouverteAt: Date; finAt: Date } | null,
  maintenant: Date,
): Promise<boolean> {
  const [presentation, option, societe] = await Promise.all([
    perimetreOccupeParPresentation(prisma, perimetre, maintenant, { saufApporteurId: apporteurId }),
    optionAppelOccupe(prisma as unknown as DbOptionAppel, {
      siren: perimetre.siren,
      siret: perimetre.entreprise ? null : perimetre.siret,
      saufApporteurId: apporteurId,
      saufDemandeId: null,
      maintenant,
    }),
    priseEnChargeSocieteOccupe(
      perimetre,
      maintenant,
      prisma as unknown as DbSociete,
      optionsFenetre(fenetre, maintenant),
    ),
  ]);
  return presentation || option || societe;
}

/**
 * `null` : SIRET invalide, ou apporteur sans contrat signé. Toute erreur de lecture remonte
 * (l'appelant ne répond alors rien sur l'entreprise : jamais « disponible » sur une panne).
 */
export async function verifierDisponibilite(
  apporteurId: string,
  siretSaisi: string,
  maintenant: Date = new Date(),
): Promise<Disponibilite | null> {
  const siret = siretSaisi.replace(/\s+/g, "");
  if (!siretValide(siret)) return null;
  const siren = siret.slice(0, 9);
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, signatureApporteur: true, siren: true },
  });
  if (!apporteur || apporteur.statut !== "signe") return null;

  // Contrat signé avant la 2.6 : l'entreprise entière, comme à la déclaration.
  const entiere = signeAvant26(apporteur.signatureApporteur);
  const moi: Etablissement = { siret, entreprise: entiere, exclus: [] };
  const perimetre = { siren, siret, entreprise: entiere };

  // La fenêtre d'une demande de CET apporteur pour ce SIRET (devis et factures postérieurs : E9b).
  const page = (await lireFenetreDemandeDuSiret(apporteurId, siret, maintenant))?.fenetre ?? null;

  const [aMoi, demandes, occupe, fenetre, signalements, premier] = await Promise.all([
    aLuiParPresentation(apporteurId, moi, siren, maintenant),
    lireDemandesAppelOuvertes(prisma, {
      siren,
      siret: entiere ? null : siret,
      maintenant,
    }),
    occupeParAutrui(apporteurId, perimetre, page, maintenant),
    fenetreOuverteParUnAutre({ siren, apporteurId }, moi, maintenant),
    lireSignalements(siren, maintenant, undefined, moi, page ?? undefined, undefined, {
      sansApporteur: true,
    }),
    premierRangEnAttenteQuiSeraitInforme(prisma, { siren, apporteurId }, moi),
  ]);

  if (aMoi === "refusable") return "non_disponible";
  if (aMoi === "oui" || demandes.some((d) => d.bloquante && estDuTitulaire(d, apporteurId)))
    return "deja_a_vous";
  if (
    occupe ||
    fenetre ||
    premier ||
    signalements.some(signalementDejaConnue) ||
    estEntrepriseDeLApporteur(apporteur, siret)
  )
    return "non_disponible";
  return "disponible";
}

/** Durée de réponse : la même pour tous les cas, au-dessus de la durée normale des lectures. */
export const DUREE_REPONSE_MS = 2000;

/** Rend le résultat (ou l'erreur) de `travail` au plus tôt après `ms`. */
export async function aDureeFixe<T>(ms: number, travail: () => Promise<T>): Promise<T> {
  const attente = new Promise<void>((resoudre) => setTimeout(resoudre, ms));
  try {
    return await travail();
  } finally {
    await attente;
  }
}
