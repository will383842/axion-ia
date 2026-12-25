/**
 * Brouillons d'e-mails écrits à la main (parcours E1) : créer ou retrouver, modifier.
 *
 * Règles tenues ICI, jamais dans l'écran :
 *   · acte `ecrire_email_manuel` et interrupteur `EMAIL_MANUEL_ACTIF` (refus net, rien n'est lu) ;
 *   · le destinataire est choisi UNIQUEMENT parmi les adresses des contacts de la fiche (aucune
 *     saisie libre : un identifiant d'adresse qui n'est pas de CE client est refusé) ;
 *   · une ligne n'est visible et modifiable que par son AUTEUR et sur SON client : sinon
 *     « introuvable », sans distinguer « existe » de « n'existe pas » ;
 *   · double clic : la clé d'idempotence rend la même ligne ;
 *   · rien n'est supprimé (aucun DELETE).
 */

import { randomUUID } from "node:crypto";

import { env } from "@/env";
import {
  CORPS_MAX,
  FORME_CLE_IDEMPOTENCE,
  OBJET_MAX,
  nettoyerObjet,
  salutationDepart,
  type DestinatairePossible,
} from "@/lib/email-manuel/composeur";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { peutEngager } from "@/server/auth/habilitations";

export interface ActeurBrouillon {
  readonly id: string;
  readonly role: string | null | undefined;
  readonly nom: string;
}

export type RefusBrouillon = "acte" | "eteint" | "inconnu" | "invalide" | "aucun_contact";

export interface EchecBrouillon {
  readonly ok: false;
  readonly refus: RefusBrouillon;
  readonly message: string;
}

const MESSAGES: Readonly<Record<RefusBrouillon, string>> = {
  acte: "Vous n'avez pas le droit d'écrire des e-mails depuis la console.",
  eteint: "L'écriture d'e-mails depuis la console n'est pas encore en service.",
  inconnu: "E-mail introuvable.",
  invalide: "Les informations saisies sont incomplètes ou trop longues.",
  aucun_contact: "Cette fiche n'a aucun contact avec une adresse e-mail.",
};

export function echecBrouillon(refus: RefusBrouillon): EchecBrouillon {
  return { ok: false, refus, message: MESSAGES[refus] };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const estUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Les deux gardes communes : l'acte, puis l'interrupteur. `null` = autorisé. */
export function garde(acteur: ActeurBrouillon): EchecBrouillon | null {
  if (!estUuid(acteur?.id)) return echecBrouillon("inconnu");
  if (!peutEngager(acteur.role, "ecrire_email_manuel")) return echecBrouillon("acte");
  if (env.EMAIL_MANUEL_ACTIF !== "true") return echecBrouillon("eteint");
  return null;
}

/** Les adresses des contacts de la fiche : seules choisissables. Contact parti ou adresse effacée : exclus. */
export async function destinatairesPossibles(
  clientId: string,
): Promise<ReadonlyArray<DestinatairePossible>> {
  const contacts = await prisma.clientContact.findMany({
    where: { clientId, statut: "actif", partiLe: null },
    orderBy: [{ estContactFacturation: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      nom: true,
      prenom: true,
      fonction: true,
      adresses: {
        where: { effaceLe: null },
        orderBy: { ajouteeLe: "asc" },
        select: { id: true, email: true },
      },
    },
  });
  return contacts.flatMap((c) =>
    c.adresses.map((a) => ({
      adresseId: a.id,
      contactId: c.id,
      nom: c.nom,
      prenom: c.prenom,
      fonction: c.fonction,
      email: a.email,
    })),
  );
}

export interface VueBrouillon {
  readonly id: string;
  readonly clientId: string;
  readonly projetId: string | null;
  readonly statut: string;
  readonly adresseId: string | null;
  readonly objet: string;
  readonly corpsSource: string;
  readonly tutoiement: boolean;
  readonly premierContact: boolean;
  readonly apercuHtml: string | null;
}

async function adresseIdDe(contactId: string | null, empreinte: string): Promise<string | null> {
  if (contactId === null) return null;
  const a = await prisma.clientContactAdresse.findFirst({
    where: { contactId, emailHash: empreinte },
    select: { id: true },
  });
  return a?.id ?? null;
}

async function vue(l: {
  id: string;
  clientId: string | null;
  projetId: string | null;
  statut: string;
  contactId: string | null;
  destinataireHash: string;
  objet: string;
  corpsSource: string;
  tutoiement: boolean;
  premierContact: boolean;
  corpsHtml: string | null;
}): Promise<VueBrouillon> {
  return {
    id: l.id,
    clientId: l.clientId ?? "",
    projetId: l.projetId,
    statut: l.statut,
    adresseId: await adresseIdDe(l.contactId, l.destinataireHash),
    objet: l.objet,
    corpsSource: l.corpsSource,
    tutoiement: l.tutoiement,
    premierContact: l.premierContact,
    apercuHtml: l.corpsHtml,
  };
}

/** Le projet est-il bien un projet de CE client ? (la base le garantit aussi : clé composée). */
async function projetDuClient(clientId: string, projetId: string): Promise<boolean> {
  const p = await prisma.projet.findFirst({
    where: { id: projetId, clientId },
    select: { id: true },
  });
  return p !== null;
}

export interface EntreeOuverture {
  readonly acteur: ActeurBrouillon;
  readonly clientId: string;
  readonly projetId?: string | null;
  readonly cleIdempotence: string;
}

export type ResultatOuverture =
  | {
      readonly ok: true;
      readonly brouillon: VueBrouillon;
      readonly destinataires: ReadonlyArray<DestinatairePossible>;
    }
  | EchecBrouillon;

/** Crée le brouillon, ou retrouve celui de la même clé (double clic) s'il est bien à cet auteur et à ce client. */
export async function ouvrirBrouillon(entree: EntreeOuverture): Promise<ResultatOuverture> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  const { acteur, clientId } = entree;
  const projetId = entree.projetId ?? null;
  if (
    !estUuid(clientId) ||
    (projetId !== null && !estUuid(projetId)) ||
    typeof entree.cleIdempotence !== "string" ||
    !FORME_CLE_IDEMPOTENCE.test(entree.cleIdempotence)
  ) {
    return echecBrouillon("inconnu");
  }
  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true } });
  if (!client) return echecBrouillon("inconnu");
  if (projetId !== null && !(await projetDuClient(clientId, projetId))) {
    return echecBrouillon("inconnu");
  }
  const destinataires = await destinatairesPossibles(clientId);

  const existant = await prisma.emailManuel.findUnique({
    where: { cleIdempotence: entree.cleIdempotence },
  });
  if (existant) {
    // Même clé, autre auteur, autre client ou autre projet : on ne révèle rien.
    if (
      existant.ecritParId !== acteur.id ||
      existant.clientId !== clientId ||
      existant.projetId !== projetId
    ) {
      return echecBrouillon("inconnu");
    }
    return { ok: true, brouillon: await vue(existant), destinataires };
  }

  const premier = destinataires[0];
  if (!premier) return echecBrouillon("aucun_contact");
  const empreinte = hashEmailForLookup(premier.email);
  if (empreinte === null) return echecBrouillon("aucun_contact");

  const salutation = salutationDepart(premier.prenom, false);
  try {
    const cree = await prisma.emailManuel.create({
      data: {
        id: randomUUID(),
        cleIdempotence: entree.cleIdempotence,
        entiteType: "Client",
        entiteId: clientId,
        clientId,
        projetId,
        contactId: premier.contactId,
        destinataireChiffre: encryptPii(premier.email),
        destinataireHash: empreinte,
        destinataireNom: premier.nom.slice(0, 200),
        expediteurNom: env.EMAIL_MANUEL_NOM_EXPEDITEUR.slice(0, 80),
        objet: "",
        corpsSource: `${salutation}\n\n`,
        ecritParId: acteur.id,
        ecritParNom: acteur.nom.slice(0, 255),
      },
    });
    return { ok: true, brouillon: await vue(cree), destinataires };
  } catch (e) {
    // Deux ouvertures simultanées : la seconde bute sur l'unicité de la clé ; on relit la gagnante.
    if ((e as { code?: unknown } | null)?.code === "P2002") {
      const gagnante = await prisma.emailManuel.findUnique({
        where: { cleIdempotence: entree.cleIdempotence },
      });
      if (
        gagnante &&
        gagnante.ecritParId === acteur.id &&
        gagnante.clientId === clientId &&
        gagnante.projetId === projetId
      ) {
        return { ok: true, brouillon: await vue(gagnante), destinataires };
      }
      return echecBrouillon("inconnu");
    }
    throw e;
  }
}

export interface EntreeModification {
  readonly acteur: ActeurBrouillon;
  readonly emailManuelId: string;
  readonly adresseId: string;
  readonly objet: string;
  readonly corpsSource: string;
  readonly tutoiement: boolean;
}

/** Lit un brouillon de CET auteur, encore brouillon. Sinon : introuvable. */
export async function lireBrouillonDeLAuteur(acteur: ActeurBrouillon, emailManuelId: string) {
  if (!estUuid(emailManuelId) || !estUuid(acteur?.id)) return null;
  const l = await prisma.emailManuel.findFirst({
    where: { id: emailManuelId, ecritParId: acteur.id, statut: "brouillon" },
  });
  // Une ligne sans client n'est pas une ligne du parcours E1 (polymorphe : autres entrées plus tard).
  return l && l.clientId !== null ? l : null;
}

export type ResultatModification =
  { readonly ok: true; readonly brouillon: VueBrouillon } | EchecBrouillon;

/** Enregistre destinataire, objet et texte. Le rendu figé précédent est périmé : il est effacé. */
export async function modifierBrouillon(entree: EntreeModification): Promise<ResultatModification> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  const ligne = await lireBrouillonDeLAuteur(entree.acteur, entree.emailManuelId);
  if (!ligne || ligne.clientId === null) return echecBrouillon("inconnu");
  const objet = nettoyerObjet(entree.objet ?? "");
  const corps = typeof entree.corpsSource === "string" ? entree.corpsSource : "";
  if (objet.length > OBJET_MAX || corps.length > CORPS_MAX || !estUuid(entree.adresseId)) {
    return echecBrouillon("invalide");
  }
  // Le destinataire se choisit parmi les adresses des contacts de CE client, et seulement elles.
  const choix = (await destinatairesPossibles(ligne.clientId)).find(
    (d) => d.adresseId === entree.adresseId,
  );
  if (!choix) return echecBrouillon("inconnu");
  const empreinte = hashEmailForLookup(choix.email);
  if (empreinte === null) return echecBrouillon("inconnu");

  // `statut: "brouillon"` dans la condition : un e-mail parti entre-temps n'est jamais réécrit.
  const n = await prisma.emailManuel.updateMany({
    where: { id: ligne.id, ecritParId: entree.acteur.id, statut: "brouillon" },
    data: {
      contactId: choix.contactId,
      destinataireChiffre: encryptPii(choix.email),
      destinataireHash: empreinte,
      destinataireNom: choix.nom.slice(0, 200),
      objet,
      corpsSource: corps,
      tutoiement: entree.tutoiement === true,
      corpsHtml: null,
      corpsTexte: null,
      messageId: null,
      modifieLe: new Date(),
    },
  });
  if (n.count !== 1) return echecBrouillon("inconnu");
  const maj = await prisma.emailManuel.findUnique({ where: { id: ligne.id } });
  if (!maj) return echecBrouillon("inconnu");
  return { ok: true, brouillon: await vue(maj) };
}
