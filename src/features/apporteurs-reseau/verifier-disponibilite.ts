/**
 * Réseau d'apporteurs — « Vérifier une entreprise » : le calcul (V3-01).
 *
 * Trois réponses seulement, jamais la cause ni l'occupant. LECTURE SEULE : rien n'est écrit, rien
 * n'est envoyé, le registre public n'est pas consulté (sa durée varie d'une entreprise à l'autre).
 * Mêmes règles que la déclaration : `occupation.ts`, demandes d'appel, file d'attente, entreprise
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
import { fenetreOuverteParUnAutre } from "./file-attente";
import { perimetreOccupe } from "./occupation";
import { estEntrepriseDeLApporteur } from "./presentations";
import { presentationOccupe, versReservationProvisoire } from "./regle-attribution";
import { lireReservations } from "./reservation-presentation";
import { lireSignalements, signalementDejaConnue } from "./signalements-presentation";

export type Disponibilite = "disponible" | "non_disponible" | "deja_a_vous";

/** L'apporteur a-t-il lui-même une réservation ou une attribution en cours sur ce périmètre ? */
async function aLuiParPresentation(
  apporteurId: string,
  moi: Etablissement,
  siren: string,
  maintenant: Date,
): Promise<boolean> {
  const siennes = await prisma.presentationEntreprise.findMany({
    where: { apporteurId, siren, statut: { in: ["reservee", "confirmee"] } },
    select: { id: true, statut: true, protegeeJusquAt: true, recueAt: true },
  });
  const ids = siennes.map((p) => p.id);
  const [etabs, reservations] = await Promise.all([lireEtablissements(ids), lireReservations(ids)]);
  return siennes.some(
    (p) =>
      memePerimetre(moi, etabs.get(p.id)!) &&
      presentationOccupe(
        p,
        maintenant,
        versReservationProvisoire(p.recueAt, reservations.get(p.id)),
      ),
  );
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

  const [aMoi, demandes, occupe, fenetre, signalements] = await Promise.all([
    aLuiParPresentation(apporteurId, moi, siren, maintenant),
    lireDemandesAppelOuvertes(prisma, {
      siren,
      siret: entiere ? null : siret,
      maintenant,
    }),
    perimetreOccupe(prisma, perimetre, maintenant, { saufApporteurId: apporteurId }),
    fenetreOuverteParUnAutre({ siren, apporteurId }, moi, maintenant),
    lireSignalements(siren, maintenant, undefined, moi),
  ]);

  if (aMoi || demandes.some((d) => d.bloquante && estDuTitulaire(d, apporteurId)))
    return "deja_a_vous";
  if (
    occupe ||
    fenetre ||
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
