/**
 * L'adresse des essais appartient-elle à quelqu'un de la base ? Apporteur, candidat, client ou
 * contact : l'essai est alors refusé. Toute lecture en panne LÈVE (l'appelant refuse).
 */

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

export type ProprietaireAdresse = "un apporteur" | "un candidat" | "un client" | "un contact";

export async function proprietaireDeLAdresse(adresse: string): Promise<ProprietaireAdresse | null> {
  const h = hashEmailForLookup(adresse);
  if (h === null) return "un contact";
  const [
    apporteur,
    changement,
    candidat,
    client,
    contactClient,
    stagiaire,
    formateur,
    demande,
    presente,
    rendezVous,
  ] = await Promise.all([
    prisma.apporteurReseau.findFirst({ where: { emailHash: h }, select: { id: true } }),
    prisma.apporteurChangementEmail.findFirst({
      where: { OR: [{ ancienEmailHash: h }, { nouvelEmailHash: h }] },
      select: { id: true },
    }),
    prisma.jobApplication.findFirst({ where: { emailHash: h }, select: { id: true } }),
    prisma.client.findFirst({ where: { contactEmail: adresse }, select: { id: true } }),
    prisma.clientContactAdresse.findFirst({ where: { emailHash: h }, select: { id: true } }),
    prisma.trainee.findFirst({ where: { email: adresse }, select: { id: true } }),
    prisma.trainer.findFirst({
      where: { OR: [{ emailHash: h }, { email: adresse }] },
      select: { id: true },
    }),
    prisma.submission.findFirst({ where: { contactEmailHash: h }, select: { id: true } }),
    prisma.presentationEntreprise.findFirst({
      where: { personneEmailHash: h },
      select: { id: true },
    }),
    prisma.calendlyEvent.findFirst({ where: { inviteeEmail: adresse }, select: { id: true } }),
  ]);
  if (apporteur || changement) return "un apporteur";
  if (candidat || formateur) return "un candidat";
  if (client || stagiaire) return "un client";
  if (contactClient || demande || presente || rendezVous) return "un contact";
  return null;
}
