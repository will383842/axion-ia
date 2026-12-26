/**
 * Le bloc « Pourquoi vous recevez ce message » (art. 14) : à qui il est encore dû, et sa présence
 * dans un rendu. Lu à la console et au départ (worker) : n'importe que la base.
 *
 * Deux sources : le contact d'origine « mention » (porté par le choix du destinataire), et l'adresse
 * saisie à la main sans fiche (F8), dont l'origine est écrite sur la première ligne
 * (`emails_manuels.origine_adresse`). L'information reste due tant qu'aucun message portant le bloc
 * n'est parti SANS REBOND vers la MÊME adresse. La trace se cherche pour la PERSONNE, jamais pour
 * toute la fiche. En cas de doute, le bloc est répété ou l'envoi refusé. Une lecture impossible
 * LÈVE : l'appelant refuse ou réessaie.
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

/**
 * La fiche où ce contact est né : une fusion le déplace, son journal garde la fiche de départ
 * (la plus ancienne fusion non défaite qui l'a emporté).
 */
async function ficheDeNaissance(contactId: string, clientId: string): Promise<string> {
  const premiere = await prisma.clientFusionElement.findFirst({
    where: { type: "contact", elementId: contactId, fusion: { defaiteLe: null } },
    orderBy: { fusion: { le: "asc" } },
    select: { fusion: { select: { absorbeId: true } } },
  });
  return premiere?.fusion.absorbeId ?? clientId;
}

/** Le premier contact né sur cette fiche, même déplacé depuis par une fusion. */
async function contactNeAvec(ficheId: string): Promise<string | null> {
  const emportes = await prisma.clientFusionElement.findMany({
    where: { type: "contact", fusion: { absorbeId: ficheId, defaiteLe: null } },
    select: { elementId: true },
  });
  const candidats = await prisma.clientContact.findMany({
    where: { OR: [{ clientId: ficheId }, { id: { in: emportes.map((e) => e.elementId) } }] },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, clientId: true },
  });
  for (const c of candidats) {
    if ((await ficheDeNaissance(c.id, c.clientId)) === ficheId) return c.id;
  }
  return null;
}

/**
 * La personne (par son contact ou son adresse) est-elle le contact né avec une fiche issue d'une
 * adresse saisie à la main ? Un contact ajouté ensuite à la fiche ne l'est pas.
 */
async function neeDUneAdresseSaisie(p: PersonneAInformer): Promise<boolean> {
  const contacts = await prisma.clientContact.findMany({
    where: {
      origine: "saisie",
      OR: [
        { adresses: { some: { emailHash: p.empreinte } } },
        ...(p.contactId ? [{ id: p.contactId }] : []),
      ],
    },
    select: { id: true, clientId: true },
  });
  for (const c of contacts) {
    const ficheId = await ficheDeNaissance(c.id, c.clientId);
    const fiche = await prisma.client.findUnique({
      where: { id: ficheId },
      select: { source: true },
    });
    if (fiche?.source === SOURCE_ADRESSE_LIBRE && (await contactNeAvec(ficheId)) === c.id) {
      return true;
    }
  }
  return false;
}

export async function informationDue(p: PersonneAInformer): Promise<InformationDue> {
  if (p.origineInformation !== null) return { due: true, origine: p.origineInformation };
  const laPersonne = [
    { destinataireHash: p.empreinte },
    ...(p.contactId ? [{ contactId: p.contactId }] : []),
  ];
  const trace =
    (await prisma.emailManuel.findFirst({
      where: { OR: laPersonne, origineAdresse: { not: null } },
      orderBy: { creeLe: "desc" },
      select: { origineAdresse: true },
    })) ??
    // Ligne vidée par un effacement : l'origine n'est plus connue, et rien ne peut partir.
    (await prisma.emailManuel.findFirst({
      where: { OR: laPersonne, premierContact: true, corpsSource: "" },
      select: { origineAdresse: true },
    }));
  // Sans trace : due seulement au contact né d'une adresse saisie, dont le premier brouillon
  // n'a pas pu être écrit.
  if (!trace && !(await neeDUneAdresseSaisie(p))) return { due: false };
  // Donnée : partie, sans rebond, et vers CETTE adresse.
  const donnee = await prisma.emailManuel.findFirst({
    where: {
      destinataireHash: p.empreinte,
      premierContact: true,
      envoyeLe: { not: null },
      rebondiLe: null,
    },
    select: { id: true },
  });
  return donnee ? { due: false } : { due: true, origine: trace?.origineAdresse ?? null };
}
