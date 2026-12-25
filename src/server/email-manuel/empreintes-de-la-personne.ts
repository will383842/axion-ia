/**
 * Toutes les empreintes d'adresses connues de la personne visée par un e-mail écrit à la main,
 * pour relire l'opposition AU DÉPART (une personne opposée ne reçoit jamais, même sur une autre
 * de ses adresses). Base, déchiffrement et empreinte seulement : sûr sur le trajet du worker.
 *
 * Aucune lecture n'est avalée : une panne, une adresse liée illisible ou une liste qu'on ne peut
 * pas dire complète LÈVENT, et rien ne part.
 */

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const PAS_MAX = 5;
const CONTACTS_MAX = 200;

export interface CibleEmailManuel {
  readonly entiteType: string;
  readonly entiteId: string;
  readonly contactId: string | null;
  readonly destinataireHash: string;
}

/** Empreinte d'une adresse liée, chiffrée ou non ; lève si elle existe mais ne se lit pas. */
function empreinteDe(adresse: string | null | undefined): string | null {
  if (!adresse) return null;
  const claire = decryptPii(adresse).trim();
  if (claire.startsWith("[")) throw new Error("adresse liée illisible");
  return hashEmailForLookup(claire);
}

export async function empreintesDeLaPersonne(cible: CibleEmailManuel): Promise<string[]> {
  const connues = new Set<string>();
  const ajouter = (...valeurs: ReadonlyArray<string | null | undefined>): void => {
    for (const v of valeurs) if (v && !v.startsWith("erased:")) connues.add(v);
  };
  ajouter(cible.destinataireHash);

  if (cible.contactId) {
    const adresses = await prisma.clientContactAdresse.findMany({
      where: { contactId: cible.contactId },
      select: { emailHash: true },
    });
    ajouter(...adresses.map((a) => a.emailHash));
  }

  const where = { id: cible.entiteId };
  switch (cible.entiteType) {
    case "ApporteurReseau": {
      const apporteur = await prisma.apporteurReseau.findUnique({
        where,
        select: { emailHash: true, submissionId: true },
      });
      ajouter(apporteur?.emailHash);
      const quittees = await prisma.apporteurChangementEmail.findMany({
        where: { apporteurId: cible.entiteId, statut: "confirmee" },
        select: { ancienEmailHash: true },
      });
      ajouter(...quittees.map((q) => q.ancienEmailHash));
      if (apporteur?.submissionId) {
        const demande = await prisma.submission.findUnique({
          where: { id: apporteur.submissionId },
          select: { contactEmail: true, contactEmailHash: true },
        });
        ajouter(demande?.contactEmailHash ?? empreinteDe(demande?.contactEmail));
      }
      break;
    }
    case "Trainer": {
      const formateur = await prisma.trainer.findUnique({
        where,
        select: {
          email: true,
          emailHash: true,
          emailRemplace: true,
          candidatureOrigine: { select: { email: true, emailHash: true } },
          candidatures: { select: { email: true, emailHash: true } },
        },
      });
      if (!formateur) break;
      ajouter(formateur.emailHash ?? empreinteDe(formateur.email));
      ajouter(empreinteDe(formateur.emailRemplace));
      for (const c of [formateur.candidatureOrigine, ...formateur.candidatures]) {
        if (c) ajouter(c.emailHash ?? empreinteDe(c.email));
      }
      break;
    }
    case "CalendlyEvent": {
      const rdv = await prisma.calendlyEvent.findUnique({
        where,
        select: {
          inviteeEmail: true,
          linkedSubmission: { select: { contactEmail: true, contactEmailHash: true } },
          linkedJobApplication: { select: { email: true, emailHash: true } },
        },
      });
      if (!rdv) break;
      ajouter(empreinteDe(rdv.inviteeEmail));
      const demande = rdv.linkedSubmission;
      if (demande) ajouter(demande.contactEmailHash ?? empreinteDe(demande.contactEmail));
      const candidature = rdv.linkedJobApplication;
      if (candidature) ajouter(candidature.emailHash ?? empreinteDe(candidature.email));
      break;
    }
    case "Trainee": {
      const stagiaire = await prisma.trainee.findUnique({ where, select: { email: true } });
      ajouter(empreinteDe(stagiaire?.email));
      break;
    }
    default:
      break; // `Client`, `ClientContact` : couverts par le contact et l'élargissement ci-dessous.
  }

  // Les autres adresses des contacts clients qui en partagent une, de proche en proche.
  for (let pas = 0; pas < PAS_MAX; pas += 1) {
    const contacts = await prisma.clientContact.findMany({
      where: { adresses: { some: { emailHash: { in: [...connues] } } } },
      select: { adresses: { select: { emailHash: true } } },
      take: CONTACTS_MAX,
    });
    if (contacts.length >= CONTACTS_MAX) break;
    const avant = connues.size;
    ajouter(...contacts.flatMap((c) => c.adresses.map((a) => a.emailHash)));
    if (connues.size === avant) return [...connues];
  }
  throw new Error("liste des adresses de la personne incomplète : rien ne part");
}
