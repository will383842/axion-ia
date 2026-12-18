/**
 * Geler le rendu (parcours E1) : ce que l'administrateur voit dans l'aperçu EST ce qui partira.
 *
 * Le HTML et le texte sont écrits sur la ligne (`corps_html`, `corps_texte`) avec le
 * `Message-ID` ; le worker les envoie tels quels. Tant que la ligne est un brouillon, un nouvel
 * aperçu réécrit simplement le rendu. L'opposition est LUE ici pour informer (bandeau ou blocage) ;
 * elle est relue à l'enfilage et AU DÉPART : l'aperçu ne décide de rien.
 */

import { env } from "@/env";
import {
  MESSAGE_ECHANGE_EN_COURS_OPPOSE,
  MESSAGE_PREMIER_CONTACT_OPPOSE,
} from "@/lib/email-manuel/composeur";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { estOpposee } from "@/server/email/opposition";

import {
  echecBrouillon,
  garde,
  lireBrouillonDeLAuteur,
  type ActeurBrouillon,
  type EchecBrouillon,
} from "./brouillon";
import { empreinteApercu, rendreEmailManuel } from "./rendu";

const DOMAINE_MESSAGE_ID = "axion-ia.com";

/** `Message-ID` tiré de l'identifiant de la ligne : stable, unique, sans donnée personnelle. */
export function messageIdEmailManuel(emailManuelId: string): string {
  return `<email-manuel-${emailManuelId}@${DOMAINE_MESSAGE_ID}>`;
}

/**
 * Premier contact = AUCUN message n'est jamais parti ou n'est en route vers cette adresse
 * (e-mails écrits à la main ni journal des envois). En cas de doute, la réponse est « premier
 * contact » : c'est le côté qui protège la personne opposée.
 */
export async function estPremierContact(
  emailManuelId: string,
  adresse: string,
  empreinte: string,
): Promise<boolean> {
  const dejaEcrit = await prisma.emailManuel.findFirst({
    where: {
      destinataireHash: empreinte,
      statut: { in: ["en_file", "envoye"] },
      id: { not: emailManuelId },
    },
    select: { id: true },
  });
  if (dejaEcrit) return false;
  const dejaEnvoye = await prisma.emailLog.findFirst({
    where: { recipient: adresse, status: "sent" },
    select: { id: true },
  });
  return dejaEnvoye === null;
}

export interface PieceMontree {
  readonly id: string;
  readonly nomFichier: string;
  readonly tailleOctets: number;
}

export interface ApercuFige {
  readonly ok: true;
  readonly objet: string;
  readonly html: string;
  readonly pieces: ReadonlyArray<PieceMontree>;
  /** À renvoyer tel quel à « Envoyer » : prouve que l'envoi porte sur CET aperçu. */
  readonly empreinte: string;
  readonly premierContact: boolean;
  /** Non nul : l'envoi est impossible (premier contact opposé). */
  readonly blocage: string | null;
  /** Non nul : bandeau (échange en cours avec une personne opposée). */
  readonly avertissement: string | null;
}

export type ResultatGel = ApercuFige | EchecBrouillon;

/** Pièces qui partiraient : acceptées ET saines. Une pièce retirée (`refusee`) n'y est plus. */
export async function piecesJoignables(emailManuelId: string): Promise<PieceMontree[]> {
  const lignes = await prisma.emailManuelPieceJointe.findMany({
    where: { emailManuelId, statut: "acceptee", antivirus: "sain" },
    orderBy: { creeLe: "asc" },
    select: { id: true, nomFichier: true, tailleOctets: true },
  });
  return lignes;
}

export async function gelerBrouillon(entree: {
  readonly acteur: ActeurBrouillon;
  readonly emailManuelId: string;
}): Promise<ResultatGel> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  const ligne = await lireBrouillonDeLAuteur(entree.acteur, entree.emailManuelId);
  if (!ligne) return echecBrouillon("inconnu");
  if (ligne.objet.trim().length < 2 || ligne.corpsSource.trim().length < 2) {
    return echecBrouillon("invalide");
  }
  const adresse = decryptPii(ligne.destinataireChiffre);
  if (!isDecryptedEmailUsable(adresse)) return echecBrouillon("inconnu");

  const premierContact = await estPremierContact(ligne.id, adresse, ligne.destinataireHash);
  const opposee = await estOpposee(adresse);
  const rendu = await rendreEmailManuel({
    objet: ligne.objet,
    corpsSource: ligne.corpsSource,
    signature: env.EMAIL_MANUEL_SIGNATURE,
    destinataire: adresse,
  });
  const messageId = messageIdEmailManuel(ligne.id);
  const n = await prisma.emailManuel.updateMany({
    where: { id: ligne.id, ecritParId: entree.acteur.id, statut: "brouillon" },
    data: {
      corpsHtml: rendu.html,
      corpsTexte: rendu.texte,
      messageId,
      premierContact,
      modifieLe: new Date(),
    },
  });
  if (n.count !== 1) return echecBrouillon("inconnu");
  const pieces = await piecesJoignables(ligne.id);
  return {
    ok: true,
    objet: rendu.objet,
    html: rendu.html,
    pieces,
    empreinte: empreinteApercu(
      rendu.objet,
      rendu.html,
      pieces.map((p) => p.id),
    ),
    premierContact,
    blocage: opposee && premierContact ? MESSAGE_PREMIER_CONTACT_OPPOSE : null,
    avertissement: opposee && !premierContact ? MESSAGE_ECHANGE_EN_COURS_OPPOSE : null,
  };
}
