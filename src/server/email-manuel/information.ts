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

/** Trace du retrait d'une personne d'une fiche (`retirerPersonne`), jamais purgée. */
const ACTION_RETRAIT_PERSONNE = "suppression-manuelle.personne";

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

/** Les fiches qui ont absorbé celle-ci ; les fusions défaites ne comptent pas. */
async function absorbantes(ficheId: string): Promise<string[]> {
  const vues = new Set([ficheId]);
  for (const id of vues) {
    const fusions = await prisma.clientFusion.findMany({
      where: { absorbeId: id, defaiteLe: null },
      select: { absorbantId: true },
    });
    fusions.forEach((f) => vues.add(f.absorbantId));
  }
  return [...vues];
}

/** Les fiches absorbées par celle-ci, de proche en proche ; `avant` borne le premier rang. */
async function absorbees(ficheId: string, avant?: Date): Promise<string[]> {
  const vues = new Set([ficheId]);
  for (const id of vues) {
    const fusions = await prisma.clientFusion.findMany({
      where: {
        absorbantId: id,
        defaiteLe: null,
        ...(avant && id === ficheId ? { le: { lt: avant } } : {}),
      },
      select: { absorbeId: true },
    });
    fusions.forEach((f) => vues.add(f.absorbeId));
  }
  return [...vues].filter((id) => id !== ficheId);
}

/**
 * La personne (par son contact ou son adresse) est concernée par les fiches : où son contact est né,
 * où il est, et celles que sa fiche avait absorbées avant qu'il y naisse (il peut être la personne
 * d'origine ressaisie). Sans contact, la fiche visée et tout ce qu'elle a absorbé.
 */
async function fichesEtContacts(p: PersonneAInformer) {
  const contacts = await prisma.clientContact.findMany({
    where: {
      OR: [
        { adresses: { some: { emailHash: p.empreinte } } },
        ...(p.contactId ? [{ id: p.contactId }] : []),
      ],
    },
    select: { id: true, clientId: true, createdAt: true },
  });
  const fiches = new Set<string>();
  for (const c of contacts) {
    const naissance = await ficheDeNaissance(c.id, c.clientId);
    fiches.add(naissance).add(c.clientId);
    if (naissance === c.clientId) {
      (await absorbees(c.clientId, c.createdAt)).forEach((f) => fiches.add(f));
    }
  }
  if (p.clientId && contacts.length === 0) {
    fiches.add(p.clientId);
    (await absorbees(p.clientId)).forEach((f) => fiches.add(f));
  }
  return { fiches, contacts: new Set(contacts.map((c) => c.id)) };
}

/**
 * La personne d'origine, encore sur la fiche, a une origine enregistrée mais n'a reçu aucun message
 * sans rebond : son origine. Sinon `null`.
 */
async function origineJamaisInformee(contactId: string): Promise<string | null> {
  const adresses = await prisma.clientContactAdresse.findMany({
    where: { contactId },
    select: { emailHash: true },
  });
  const siennes = { destinataireHash: { in: adresses.map((a) => a.emailHash) } };
  const trace = await prisma.emailManuel.findFirst({
    where: { OR: [{ contactId }, siennes], origineAdresse: { not: null } },
    orderBy: { creeLe: "desc" },
    select: { origineAdresse: true },
  });
  if (!trace) return null;
  const donnee = await prisma.emailManuel.findFirst({
    where: { ...siennes, premierContact: true, envoyeLe: { not: null }, rebondiLe: null },
    select: { id: true },
  });
  return donnee ? null : trace.origineAdresse;
}

/**
 * Ce que doit une fiche née d'une adresse saisie, sans ligne propre à la personne :
 *   · au contact né avec elle (premier brouillon jamais écrit) : due, origine inconnue ;
 *   · à tout autre, tant que la personne d'origine n'a pas été informée : son origine (un nom et une
 *     adresse corrigés créent un nouveau contact) ;
 *   · quand une personne a été retirée de la fiche, on ne sait plus qui a été informé : bloc répété
 *     avec l'origine gardée sur la fiche, sinon refus.
 */
async function dueParLaFiche(p: PersonneAInformer): Promise<{ origine: string | null } | null> {
  const { fiches, contacts } = await fichesEtContacts(p);
  let due: { origine: string | null } | null = null;
  for (const ficheId of fiches) {
    const fiche = await prisma.client.findUnique({
      where: { id: ficheId },
      select: { source: true },
    });
    if (fiche?.source !== SOURCE_ADRESSE_LIBRE) continue;
    const chaine = await absorbantes(ficheId);
    const retrait = await prisma.activityLog.findFirst({
      where: {
        action: ACTION_RETRAIT_PERSONNE,
        OR: chaine.map((id) => ({ changes: { path: ["clientId"], equals: id } })),
      },
      select: { id: true },
    });
    if (retrait) {
      const gardee = await prisma.emailManuel.findFirst({
        where: { clientId: { in: chaine }, origineAdresse: { not: null } },
        orderBy: { creeLe: "asc" },
        select: { origineAdresse: true },
      });
      if (!gardee) return { origine: null };
      due = { origine: gardee.origineAdresse };
      continue;
    }
    const premier = await contactNeAvec(ficheId);
    if (premier === null) continue;
    if (contacts.has(premier)) return { origine: null };
    const origine = await origineJamaisInformee(premier);
    if (origine !== null) due = { origine };
  }
  return due;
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
  // Sans trace propre à la personne : la fiche née d'une adresse saisie en décide.
  const fiche = trace ? null : await dueParLaFiche(p);
  if (!trace && !fiche) return { due: false };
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
  const origine = trace ? trace.origineAdresse : (fiche?.origine ?? null);
  return donnee ? { due: false } : { due: true, origine };
}
