/**
 * Le PRÉAVIS appliqué rencontre par rencontre : QUI est protégé
 * (chantier visio ; décision de Will du 29/09, REPONSES-WILL « OUVERTURE = 1 »,
 * LOTS-EXECUTION §0, ligne « Préavis » ; ADR 0056 ; PR 5).
 *
 * ## Ce module ne déclare PAS la règle
 *
 * La déclaration du préavis (`PREAVIS_SOUS_TRAITANTS`), son code de refus et
 * le texte montré à Will (`refusPourPreavis`) ont UNE source :
 * `src/server/visio/visio-annonce.ts` (anti-doublon D2, verrou
 * `les-interrupteurs-publics-ont-une-seule-source.spec.ts`). Ce module ne fait
 * que la LECTURE de la base : à quel(s) client(s) une rencontre se rattache, et
 * l'un d'eux est-il actif (règle B3, `estClientActifParId`) ?
 *
 * ## Qui est protégé : le client actif, validé OU reconnaissable
 *
 * « SEULES les visios de ce(s) client(s) actif(s) sont refusées […] bloquées
 * automatiquement » (Will, 29/09). Or une rencontre Calendly naît « à classer »,
 * sans client validé (A4 : validée seulement « Après l'appel »). Ne regarder que
 * `clientId` laisserait enregistrer le client actif qui réserve « Discutons de
 * votre projet IA ». Une rencontre est donc bloquée si elle se rattache à un
 * client actif par l'un de ces liens :
 *
 *   · le client VALIDÉ (`clientId`) ;
 *   · le client PROPOSÉ (`clientProposeId`) — proposer n'est pas ranger (A4),
 *     mais c'est assez pour ne PAS enregistrer ;
 *   · le client d'un participant (`RencontreParticipant.clientId`, ou celui de
 *     sa fiche personne `contactId`) ;
 *   · une adresse connue d'une personne d'un client (`ClientContactAdresse`) qui
 *     est celle de l'invité Calendly ou d'un participant (clé `emailHash`).
 *
 * Un VRAI prospect (aucun de ces liens) reste enregistrable sans attendre le
 * préavis. Dans le doute on bloque : Will prend des notes à la main.
 *
 * Tests : `un-client-actif-n-est-pas-enregistre-avant-la-fin-du-preavis`,
 * `un-prospect-est-enregistrable-sans-attendre-le-preavis`,
 * `sans-date-de-preavis-tout-client-actif-est-refuse`.
 *
 * Module sans `server-only` : la liste du jour le lit aussi.
 */

import type { PrismaClient } from "../../../prisma/generated/client";
import { dateEffetPreavis } from "@/lib/email/templates/preavis-sous-traitants";
import { decryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { estClientActifParId } from "./preavis-destinataires";
import { refusPourPreavis, type Preavis } from "./visio-annonce";

/** Nom du gabarit du préavis dans `email_outbox` (même valeur que `preavis-envoi.ts`). */
const GABARIT_PREAVIS_OUTBOX = "preavis-sous-traitants";

/** Ce que `lirePreavis` et `clientSansSonPreavis` lisent de `email_outbox`. */
export type LecteurPreavisOutbox = Pick<PrismaClient, "emailOutbox">;

/**
 * LIT le préavis dans `email_outbox` (plus de constante posée à la main).
 *
 * - aucune ligne : `null` (le préavis n'est pas parti, tout client actif est refusé) ;
 * - au moins une ligne encore `a_valider` ou `approuve` non envoyée : `null`
 *   (campagne en cours : refus tant qu'elle n'est pas finie) ;
 * - sinon : `envoyeLe` = le plus récent `envoyeAt`, `finLe` = ce jour + 30 jours
 *   (`dateEffetPreavis`, même règle que le gabarit). Les lignes refusées sont
 *   ignorées. Aucune ligne envoyée : `null`.
 */
export async function lirePreavis(db: LecteurPreavisOutbox): Promise<Preavis | null> {
  const lignes = await db.emailOutbox.findMany({
    where: { template: GABARIT_PREAVIS_OUTBOX },
    select: { statut: true, envoyeAt: true, clientId: true, recipient: true },
  });
  return preavisDepuisLignes(lignes);
}

export function preavisDepuisLignes(
  lignes: ReadonlyArray<{ statut: string; envoyeAt: Date | null }>,
): Preavis | null {
  if (lignes.length === 0) return null;
  let plusRecent: Date | null = null;
  for (const l of lignes) {
    if (l.statut === "refuse") continue;
    // Pas encore parti : à valider, approuvé non envoyé, ou « envoyé » sans date.
    if (l.statut !== "envoye" || l.envoyeAt === null) return null;
    if (plusRecent === null || l.envoyeAt.getTime() > plusRecent.getTime()) plusRecent = l.envoyeAt;
  }
  if (plusRecent === null) return null;
  return {
    envoyeLe: plusRecent.toISOString(),
    finLe: dateEffetPreavis(plusRecent).toISOString(),
  };
}

/** Un préavis ENVOYÉ à ce client : par fiche, par adresse de la fiche, ou par adresse d'un contact. */
export function clientAEuSonPreavis(
  envoyes: ReadonlyArray<{ clientId: string | null; recipient: string }>,
  client: { id: string; adresses: ReadonlyArray<string>; empreintes: ReadonlyArray<string> },
): boolean {
  const adresses = new Set(client.adresses.map((a) => a.trim().toLowerCase()).filter(Boolean));
  const empreintes = new Set(client.empreintes);
  return envoyes.some((e) => {
    if (e.clientId === client.id) return true;
    const r = e.recipient.trim().toLowerCase();
    if (r === "") return false;
    if (adresses.has(r)) return true;
    const h = hashEmailForLookup(r);
    return h !== null && empreintes.has(h);
  });
}

/**
 * Décision de Will : un client devenu actif APRÈS la campagne, ou dont le
 * préavis a été refusé, sans préavis envoyé à l'une de ses adresses, est traité
 * comme SOUS préavis : il lui faut son propre préavis de 30 jours.
 */
export async function clientSansSonPreavis(
  db: LecteurRattachement & LecteurPreavisOutbox,
  clientId: string,
): Promise<boolean> {
  const lignes = await db.emailOutbox.findMany({
    where: { template: GABARIT_PREAVIS_OUTBOX },
    select: { statut: true, envoyeAt: true, clientId: true, recipient: true },
  });
  const envoyes = lignes.filter((l) => l.statut === "envoye" && l.envoyeAt !== null);
  if (envoyes.some((l) => l.clientId === clientId)) return false;

  const fiche = await db.client.findUnique({
    where: { id: clientId },
    select: { contactEmail: true },
  });
  const contacts = await db.clientContact.findMany({
    where: { clientId },
    select: { id: true },
  });
  const adressesContacts =
    contacts.length === 0
      ? []
      : await db.clientContactAdresse.findMany({
          where: { contactId: { in: contacts.map((c) => c.id) }, effaceLe: null },
          select: { email: true, emailHash: true },
        });
  const adresses: string[] = [];
  const empreintes: string[] = [];
  if (fiche?.contactEmail) {
    adresses.push(decryptPii(fiche.contactEmail));
    adresses.push(fiche.contactEmail);
  }
  for (const a of adressesContacts) {
    adresses.push(a.email);
    empreintes.push(a.emailHash);
  }
  return !clientAEuSonPreavis(envoyes, { id: clientId, adresses, empreintes });
}

/**
 * Le préavis d'une entrée de route : la valeur INJECTÉE par un test, sinon la
 * valeur LUE en base. `propreExige` = vrai quand elle est lue (en production) :
 * chaque client actif doit alors avoir reçu son propre préavis.
 */
export async function preavisDeLEntree(
  db: LecteurPreavisOutbox,
  injecte: Preavis | null | undefined,
): Promise<{ preavis: Preavis | null; propreExige: boolean }> {
  if (injecte !== undefined) return { preavis: injecte, propreExige: false };
  return { preavis: await lirePreavis(db), propreExige: true };
}

/** Le préavis court-il encore, maintenant ? Dérivé de la règle unique (`refusPourPreavis`). */
export function preavisEnCours(maintenant: Date, preavis: Preavis | null): boolean {
  return refusPourPreavis({ valide: true, actif: true }, maintenant, preavis).refuse;
}

/** Ce que voit l'extension quand une rencontre est bloquée : `finLe` nul = pas de date encore. */
export interface BlocagePreavis {
  readonly finLe: string | null;
  /** Le texte de `refusPourPreavis`, tel quel. */
  readonly message: string;
}

export type LecteurRattachement = Pick<
  PrismaClient,
  "rencontre" | "rencontreParticipant" | "clientContact" | "clientContactAdresse" | "client"
>;

/**
 * Les clients auxquels cette rencontre se rattache (validé, proposé,
 * participants, adresses reconnues). Sans doublon, sans ordre.
 */
export async function clientsDeLaRencontre(
  db: LecteurRattachement,
  rencontreId: string,
): Promise<string[]> {
  const r = await db.rencontre.findUnique({
    where: { id: rencontreId },
    select: {
      clientId: true,
      clientProposeId: true,
      calendlyEvent: { select: { inviteeEmail: true } },
    },
  });
  if (!r) return [];
  const ids = new Set<string>();
  if (r.clientId) ids.add(r.clientId);
  if (r.clientProposeId) ids.add(r.clientProposeId);

  const participants = await db.rencontreParticipant.findMany({
    where: { rencontreId },
    select: { clientId: true, contactId: true, emailHash: true },
  });
  const contacts = new Set<string>();
  const empreintes = new Set<string>();
  const invite = hashEmailForLookup(r.calendlyEvent?.inviteeEmail ?? null);
  if (invite) empreintes.add(invite);
  for (const p of participants) {
    if (p.clientId) ids.add(p.clientId);
    if (p.contactId) contacts.add(p.contactId);
    if (p.emailHash) empreintes.add(p.emailHash);
  }

  if (empreintes.size > 0) {
    const adresses = await db.clientContactAdresse.findMany({
      where: { emailHash: { in: [...empreintes] }, effaceLe: null },
      select: { contactId: true },
    });
    for (const a of adresses) contacts.add(a.contactId);
  }
  if (contacts.size > 0) {
    const fiches = await db.clientContact.findMany({
      where: { id: { in: [...contacts] } },
      select: { clientId: true },
    });
    for (const f of fiches) ids.add(f.clientId);
  }
  return [...ids];
}

/**
 * Cette rencontre est-elle bloquée par le préavis ? `null` si elle peut
 * s'enregistrer (préavis échu, ou aucun client actif rattachable).
 */
export async function blocagePreavis(
  db: LecteurRattachement,
  rencontreId: string,
  maintenant: Date,
  preavis: Preavis | null,
  options: { readonly propreExige?: boolean } = {},
): Promise<BlocagePreavis | null> {
  const propreExige = options.propreExige === true;
  // Préavis échu : personne n'est plus protégé, aucune lecture — sauf le client
  // actif sans préavis à lui (décision de Will), qu'il faut chercher.
  if (!propreExige && !preavisEnCours(maintenant, preavis)) return null;
  for (const id of await clientsDeLaRencontre(db, rencontreId)) {
    if (!(await estClientActifParId(db, id))) continue;
    // Client actif sans préavis envoyé à l'une de ses adresses : traité comme
    // SOUS préavis (`null` = « le préavis n'est pas encore parti »).
    const sansLeSien =
      propreExige &&
      (await clientSansSonPreavis(db as LecteurRattachement & LecteurPreavisOutbox, id));
    const retenu = sansLeSien ? null : preavis;
    // `valide: true` : un client actif RECONNAISSABLE est protégé comme un client
    // validé (décision de Will du 29/09, voir l'en-tête).
    const refus = refusPourPreavis({ valide: true, actif: true }, maintenant, retenu);
    if (refus.refuse) return { finLe: retenu?.finLe ?? null, message: refus.message };
  }
  return null;
}

/** « 30/10/2026 », comme `refusPourPreavis`. */
function jourFr(iso: string): string {
  const [a, m, j] = iso.slice(0, 10).split("-");
  return `${j}/${m}/${a}`;
}

/** Une ligne pour la console (page « Enregistreur ») : où en est le préavis. */
export function etatDuPreavis(maintenant: Date, preavis: Preavis | null): string {
  if (preavis === null) {
    return "Préavis pas encore parti : aucun client actif n'est enregistré (notes à la main). Les prospects, oui.";
  }
  return preavisEnCours(maintenant, preavis)
    ? `Pas d'enregistrement des clients actifs avant le ${jourFr(preavis.finLe)}. Les prospects, oui.`
    : "Préavis échu : les clients actifs s'enregistrent comme les autres.";
}
