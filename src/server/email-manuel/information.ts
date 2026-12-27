/**
 * Le bloc « Pourquoi vous recevez ce message » (art. 14) : à qui il est encore dû, et sa présence
 * dans un rendu. Lu à la console et au départ (worker) : n'importe que la base.
 *
 * Deux sources : le contact d'origine « mention » (porté par le choix du destinataire), et l'adresse
 * saisie à la main sans fiche (F8), dont l'origine est écrite sur la première ligne
 * (`emails_manuels.origine_adresse`). L'information reste due tant qu'aucun message portant le bloc
 * n'est parti SANS REBOND vers la MÊME adresse. La trace se cherche pour la PERSONNE, jamais pour
 * toute la fiche. En cas de doute, le bloc est répété ou l'envoi refusé : jamais l'origine d'une
 * personne n'est écrite à une autre. Une lecture impossible LÈVE : l'appelant refuse ou réessaie.
 *
 * Un effacement constaté sur une ligne vaut pour toutes les lignes de la même adresse, du même
 * contact et, hors fiche client, de la même fiche (son adresse a pu changer depuis).
 *
 * La trace se cherche d'abord par l'ADRESSE. Trouvée par le seul contact (adresse changée), elle ne
 * vaut que si le nom du contact est renseigné et égal à celui de la ligne. Une personne effacée est
 * refusée, informée ou non.
 *
 * Limite connue : si le premier message est parti vers une adresse fautive SANS rebond, puis que le
 * nom et l'adresse sont corrigés, le nouveau contact ne reçoit pas le bloc. Rien ne le distingue
 * d'un contact ajouté à la main à une personne déjà informée.
 */

import { PII_DECRYPT_PLACEHOLDER, decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { estFicheClient } from "./fiche";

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
  /** Toutes les adresses connues de la personne : un effacement sur l'une vaut pour toutes. */
  readonly empreintesDeLaPersonne: ReadonlyArray<string>;
  readonly contactId: string | null;
  readonly clientId: string | null;
  /** `ORIGINE_MENTION` pour un contact « mention », sinon `null`. */
  readonly origineInformation: string | null;
  /** La fiche d'où l'on écrit : ses e-mails passés comptent, sauf fiche client. */
  readonly fiche?: FicheVisee;
}

export interface FicheVisee {
  readonly entiteType: string;
  readonly entiteId: string;
}

export type InformationDue =
  | { readonly due: false }
  /**
   * `origine` nulle : due, mais l'origine n'est pas connue : rien ne peut partir. `effacee` : elle
   * a été enregistrée, puis effacée avec les données de la personne.
   */
  | { readonly due: true; readonly origine: string | null; readonly effacee?: true };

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

/** Un premier message est-il parti, sans rebond, vers l'une de ces adresses ? */
async function dejaInformee(empreintes: string[]): Promise<boolean> {
  const donnee = await prisma.emailManuel.findFirst({
    where: {
      destinataireHash: { in: empreintes },
      premierContact: true,
      envoyeLe: { not: null },
      rebondiLe: null,
    },
    select: { id: true },
  });
  return donnee !== null;
}

/**
 * Sans ligne propre à la personne, une fiche née d'une adresse saisie refuse l'envoi (l'origine de
 * cette personne n'est pas connue) :
 *   · au contact né avec elle (premier brouillon jamais écrit) ;
 *   · à tout autre, tant que ce premier contact n'a rien reçu sans rebond à une adresse actuelle
 *     (un nom et une adresse corrigés créent un nouveau contact) ;
 *   · quand une personne a été retirée de la fiche : on ne sait plus qui a été informé.
 * La reprise se fait par la saisie, avec la propre origine de la personne.
 */
async function refuseParLaFiche(p: PersonneAInformer): Promise<boolean> {
  const { fiches, contacts } = await fichesEtContacts(p);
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
    if (retrait) return true;
    const premier = await contactNeAvec(ficheId);
    if (premier === null) continue;
    if (contacts.has(premier)) return true;
    const adresses = await prisma.clientContactAdresse.findMany({
      where: { contactId: premier },
      select: { emailHash: true },
    });
    if (!(await dejaInformee(adresses.map((a) => a.emailHash)))) return true;
  }
  return false;
}

/** Copie de `NOM_A_COMPLETER` (contact-facturation) : ce module n'importe pas le domaine Qualiopi. */
const NOM_NON_RENSEIGNE = "Nom à compléter";

/** Le nom du contact est renseigné ET c'est celui écrit sur la ligne. */
export const memeNomRenseigne = (nom: string | null | undefined, surLaLigne: string | null) =>
  !!nom?.trim() && nom !== NOM_NON_RENSEIGNE && nom.slice(0, 200) === surLaLigne;

type QuiEstVise = { readonly destinataireHash: string } | { readonly contactId: string };

/** La dernière ligne qui porte une origine, sinon la ligne vidée (l'origine n'est plus connue). */
async function traceDe(qui: QuiEstVise) {
  const select = { origineAdresse: true, destinataireNom: true } as const;
  return (
    (await prisma.emailManuel.findFirst({
      where: { ...qui, origineAdresse: { not: null } },
      orderBy: { creeLe: "desc" },
      select,
    })) ??
    (await prisma.emailManuel.findFirst({
      where: { ...qui, premierContact: true, corpsSource: "" },
      select,
    }))
  );
}

/**
 * Effacement constaté sur les e-mails déjà écrits à la personne. Une seule règle pour le refus,
 * le masque du brouillon et l'historique.
 *
 * Lignes neutralisées par un effacement (`neutraliserEmailsManuelsPour`) : nom du destinataire et
 * texte vidés. Une ligne seulement vidée de son contenu garde le nom : ce destinataire est un tiers.
 * Ligne de STAGIAIRE : nom et texte sont gardés (règle formation), seule l'adresse devient
 * `erased:…`. Adresse illisible = on ne sait pas : LÈVE.
 *
 * Hors fiche client, la fiche désigne une seule personne : ses lignes comptent même parties à une
 * ancienne adresse. Une fiche client en porte plusieurs : elle ne compte pas.
 */
export async function effacementConstate(qui: {
  readonly empreintes: ReadonlyArray<string>;
  readonly contactId: string | null;
  readonly fiche?: FicheVisee | undefined;
}): Promise<boolean> {
  const { fiche } = qui;
  const siennes = [
    { destinataireHash: { in: [...qui.empreintes] } },
    ...(qui.contactId ? [{ contactId: qui.contactId }] : []),
    ...(fiche && !estFicheClient(fiche.entiteType)
      ? [{ entiteType: fiche.entiteType, entiteId: fiche.entiteId }]
      : []),
  ];
  const ligne = await prisma.emailManuel.findFirst({
    where: { OR: siennes, destinataireNom: null, corpsSource: "" },
    select: { id: true },
  });
  if (ligne !== null) return true;
  const deStagiaire = await prisma.emailManuel.findMany({
    where: { OR: siennes, entiteType: "Trainee" },
    select: { destinataireChiffre: true },
  });
  return deStagiaire.some((l) => {
    const adresse = decryptPii(l.destinataireChiffre);
    if (adresse === PII_DECRYPT_PLACEHOLDER) throw new Error("adresse illisible");
    return adresse.startsWith("erased:");
  });
}

export async function informationDue(p: PersonneAInformer): Promise<InformationDue> {
  // Avant tout : informée ou non, une personne effacée est refusée.
  const effacee = await effacementConstate({
    empreintes: [p.empreinte, ...p.empreintesDeLaPersonne],
    contactId: p.contactId,
    fiche: p.fiche,
  });
  if (effacee) return { due: true, origine: null, effacee: true };
  // Contact « mention » : son origine est connue, et le bloc ne se répète pas une fois reçu.
  if (p.origineInformation !== null) {
    return (await dejaInformee([p.empreinte]))
      ? { due: false }
      : { due: true, origine: p.origineInformation };
  }
  let trace = await traceDe({ destinataireHash: p.empreinte });
  // Trouvée par le seul contact : il a pu changer de personne (nom et adresse corrigés).
  let autrePersonne = false;
  if (!trace && p.contactId) {
    trace = await traceDe({ contactId: p.contactId });
    if (trace) {
      const contact = await prisma.clientContact.findUnique({
        where: { id: p.contactId },
        select: { nom: true },
      });
      autrePersonne = !memeNomRenseigne(contact?.nom, trace.destinataireNom);
    }
  }
  // Sans trace propre à la personne : la fiche née d'une adresse saisie en décide.
  if (!trace && !(await refuseParLaFiche(p))) return { due: false };
  // Donnée : partie, sans rebond, et vers CETTE adresse.
  if (await dejaInformee([p.empreinte])) return { due: false };
  if (autrePersonne) return { due: true, origine: null };
  if (trace && trace.origineAdresse === null) return { due: true, origine: null, effacee: true };
  return { due: true, origine: trace?.origineAdresse ?? null };
}
