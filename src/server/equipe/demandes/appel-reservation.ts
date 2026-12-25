/**
 * Création de la présentation « reservee » d'un contact d'appel, hors du module des gestes : celui-ci écrit le journal des
 * déclarations d'appel et ne chiffre rien lui-même (les textes du journal passent par `parole-appel.ts`) ; les coordonnées de la
 * personne d'une présentation se chiffrent ici.
 */
import { lireAvenantEnregistre } from "@/features/apporteurs-reseau/avenant/depot";
import { enregistrerEtablissement } from "@/features/apporteurs-reseau/etablissement-presentation";
import { validationParRendezVousActive } from "@/features/apporteurs-reseau/interrupteur-rendez-vous";
import { reservationSuffitActive } from "@/features/apporteurs-reseau/interrupteur-reservation-suffit";
import { finReservation, regleDe } from "@/features/apporteurs-reseau/regle-attribution";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import type { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Crée la présentation « reservee » et sa réservation de 60 jours (même recette que `reserver()` de la garde). */
export async function reserverPresentation(
  tx: Tx,
  d: { submissionId: string; siret: string },
  siren: string,
  apporteurId: string,
  declareAt: Date,
): Promise<string> {
  const s = await tx.submission.findUnique({
    where: { id: d.submissionId },
    select: { companyName: true, contactName: true, contactEmail: true, contactPhone: true },
  });
  const nom = s?.contactName ? decryptPii(s.contactName).trim() : "";
  const email = s?.contactEmail ? decryptPii(s.contactEmail).trim() : "";
  const denomination = (s?.companyName ?? "").trim() || "Entreprise à identifier";
  const c = await tx.presentationEntreprise.create({
    data: {
      apporteurId,
      siren,
      statut: "reservee",
      denomination: denomination.slice(0, 250),
      personneNom: encryptPii(nom),
      personneEmail: encryptPii(email),
      personneEmailHash: EMAIL.test(email) ? hashEmailForLookup(email) || null : null,
      personneTelephone: s?.contactPhone ? encryptPii(decryptPii(s.contactPhone).trim()) : null,
      // La date de déclaration de l'appel sert d'heure de réception : rang et réservation partent d'elle.
      recueAt: declareAt,
      note: "Appel noté par l'apporteur",
    },
    select: { id: true },
  });
  await enregistrerEtablissement(c.id, d.siret, false, tx as never);
  const signature = (
    await tx.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { signatureApporteur: true },
    })
  )?.signatureApporteur;
  // Une erreur de lecture n'est jamais avalée : la transaction échoue (fermé, rien d'écrit), comme `garde-clic.ts`.
  const avenant = await lireAvenantEnregistre(apporteurId, tx as never);
  const regle = regleDe(signature, validationParRendezVousActive(), avenant, declareAt, {
    reservationSuffit: reservationSuffitActive(),
  });
  // Même règle que `presentations.ts` : « reservation » pour un contrat 2.11 (interrupteur 5b allumé), sinon « rendez_vous ».
  if (regle === "rendez_vous" || regle === "reservation") {
    await tx.presentationReservation.create({
      data: {
        presentationId: c.id,
        regle,
        reserveeJusquAt: finReservation(declareAt),
      },
    });
  }
  return c.id;
}
