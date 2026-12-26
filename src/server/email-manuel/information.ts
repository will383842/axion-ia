/**
 * Le bloc « Pourquoi vous recevez ce message » (art. 14) : à qui il est encore dû, et sa présence
 * dans un rendu. Lu à la console et au départ (worker) : n'importe que la base.
 *
 * Deux sources : le contact d'origine « mention » (porté par le choix du destinataire), et l'adresse
 * saisie à la main sans fiche (F8), dont l'origine est écrite sur la première ligne
 * (`emails_manuels.origine_adresse`). L'information reste due tant qu'aucun message portant le bloc
 * n'est parti. Une lecture impossible LÈVE : l'appelant refuse ou réessaie.
 */

import { prisma } from "@/lib/prisma";

/** Marque posée par le gabarit sur le bloc : le texte saisi, échappé, ne peut pas la produire. */
export const MARQUE_BLOC_INFORMATION = 'data-information="premier-contact"';

export const blocInformationPresent = (html: string | null | undefined): boolean =>
  typeof html === "string" && html.includes(MARQUE_BLOC_INFORMATION);

/** Fiche née d'une adresse saisie à la main (`clients.source`). */
export const SOURCE_ADRESSE_LIBRE = "email-manuel";

export interface PersonneAInformer {
  readonly empreinte: string;
  readonly contactId: string | null;
  readonly clientId: string | null;
  /** `ORIGINE_MENTION` pour un contact « mention », sinon `null`. */
  readonly origineInformation: string | null;
}

export type InformationDue =
  | { readonly due: false }
  /** `origine` nulle : due, mais l'origine n'a pas été enregistrée : rien ne peut partir. */
  | { readonly due: true; readonly origine: string | null };

export async function informationDue(p: PersonneAInformer): Promise<InformationDue> {
  if (p.origineInformation !== null) return { due: true, origine: p.origineInformation };
  const laPersonne = [
    { destinataireHash: p.empreinte },
    ...(p.contactId ? [{ contactId: p.contactId }] : []),
  ];
  const saisie = await prisma.emailManuel.findFirst({
    where: { OR: laPersonne, origineAdresse: { not: null } },
    orderBy: { creeLe: "desc" },
    select: { origineAdresse: true },
  });
  if (saisie) {
    const donnee = await prisma.emailManuel.findFirst({
      where: { OR: laPersonne, premierContact: true, envoyeLe: { not: null } },
      select: { id: true },
    });
    return donnee ? { due: false } : { due: true, origine: saisie.origineAdresse };
  }
  // Fiche née d'une adresse saisie, dont le premier brouillon n'a pas pu être écrit.
  if (!p.contactId || !p.clientId) return { due: false };
  const contact = await prisma.clientContact.findFirst({
    where: { id: p.contactId, origine: "saisie" },
    select: { client: { select: { source: true } } },
  });
  if (contact?.client?.source !== SOURCE_ADRESSE_LIBRE) return { due: false };
  const enregistree = await prisma.emailManuel.findFirst({
    where: { clientId: p.clientId, origineAdresse: { not: null } },
    select: { id: true },
  });
  return enregistree ? { due: false } : { due: true, origine: null };
}
