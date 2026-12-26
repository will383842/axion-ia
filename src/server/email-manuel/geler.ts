/**
 * Geler le rendu : ce que l'administrateur voit dans l'aperçu EST ce qui partira.
 *
 * Le HTML et le texte sont écrits sur la ligne (`corps_html`, `corps_texte`) avec le
 * `Message-ID` ; le worker les envoie tels quels. Tant que la ligne est un brouillon, un nouvel
 * aperçu réécrit le rendu. Une personne bloquée (opposition, effacement, rebond) n'a pas d'aperçu.
 */

import { env } from "@/env";
import { OBJET_MAX, corpsSansTexte } from "@/lib/email-manuel/composeur";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { lireBrouillonDeLAuteur } from "./brouillon";
import { echec, garde, journaliserGeste, type ActeurBrouillon, type Echec } from "./commun";
import { AVANT_APERCU, blocageEnvoi } from "./eligibilite";
import { informationDue } from "./information";
import { choixDeLaFiche } from "./fiche";
import { piecesJoignables, type PieceMontree } from "./pieces-envoi";
import { prestationRefusee } from "./projet";
import { RefusRendu, empreinteApercu, rendreEmailManuel, type RenduFige } from "./rendu";
import { OPTIONS_TRANSACTION, brouillonNeutralise, lireEmailVerrouille } from "./verrou-email";

const DOMAINE_MESSAGE_ID = "axion-ia.com";

/** `Message-ID` tiré de l'identifiant de la ligne : stable, unique, sans donnée personnelle. */
export function messageIdEmailManuel(emailManuelId: string): string {
  return `<email-manuel-${emailManuelId}@${DOMAINE_MESSAGE_ID}>`;
}

export interface ApercuFige {
  readonly ok: true;
  readonly objet: string;
  readonly html: string;
  readonly pieces: ReadonlyArray<PieceMontree>;
  /** À renvoyer tel quel à « Envoyer » : prouve que l'envoi porte sur CET aperçu. */
  readonly empreinte: string;
  readonly premierContact: boolean;
}

export type ResultatGel = ApercuFige | Echec;

export async function gelerBrouillon(entree: {
  readonly acteur: ActeurBrouillon;
  readonly emailManuelId: string;
}): Promise<ResultatGel> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  const { acteur } = entree;
  const ligne = await lireBrouillonDeLAuteur(acteur, entree.emailManuelId);
  if (!ligne) return echec("inconnu");
  const objet = ligne.objet.trim();
  if (objet.length < 2 || objet.length > OBJET_MAX || corpsSansTexte(ligne.corpsSource)) {
    return echec("incomplet");
  }
  const adresse = decryptPii(ligne.destinataireChiffre);
  if (!isDecryptedEmailUsable(adresse)) return echec("inconnu");

  const fiche = await choixDeLaFiche(ligne.entiteType, ligne.entiteId);
  if (!fiche.ok) return fiche;
  const choix = fiche.choix.find(
    (c) => c.contactId === ligne.contactId && c.empreinte === ligne.destinataireHash,
  );
  if (!choix) {
    return echec("inconnu", "Cette adresse n'est plus sur la fiche : choisissez-en une autre.");
  }
  if (await prestationRefusee(ligne.projetId, choix.clientId)) return echec("projet");
  const destinataire = {
    choix,
    clientId: choix.clientId,
    entiteType: ligne.entiteType,
    entiteId: ligne.entiteId,
  };
  const blocage = await blocageEnvoi({ ...destinataire, rendu: AVANT_APERCU });
  if (blocage !== null) return echec("bloque", blocage);
  // Relu à CHAQUE aperçu : le bloc suit le destinataire et ce qui est déjà parti.
  const information = await informationDue({ ...choix, clientId: choix.clientId });
  const origine = information.due ? information.origine : ligne.origineAdresse;
  // Une ligne sans origine ne garde pas un bloc qui n'est plus dû : elle ne pourrait plus le rendre.
  const premierContact = information.due || (ligne.premierContact && ligne.origineAdresse !== null);

  let rendu: RenduFige;
  try {
    rendu = await rendreEmailManuel({
      objet: ligne.objet,
      corpsSource: ligne.corpsSource,
      signature: env.EMAIL_MANUEL_SIGNATURE,
      destinataire: adresse,
      premierContact,
      origineAdresse: origine,
    });
  } catch (e) {
    if (e instanceof RefusRendu) return echec(e.refus, e.message);
    throw e;
  }
  // Le refus n'est levé que si le bloc est bien dans CE rendu.
  const apresRendu = await blocageEnvoi({ ...destinataire, rendu: rendu.html });
  if (apresRendu !== null) return echec("bloque", apresRendu);

  const ecrit = await prisma.$transaction(async (tx): Promise<Echec | null> => {
    const v = await lireEmailVerrouille(tx, ligne.id);
    if (!v || v.ecrit_par_id !== acteur.id) return echec("inconnu");
    if (brouillonNeutralise(v)) return echec("neutralise");
    // Ce qui a été rendu doit être ce qui est encore en base.
    const n = await tx.emailManuel.updateMany({
      where: {
        id: ligne.id,
        ecritParId: acteur.id,
        statut: "brouillon",
        destinataireHash: ligne.destinataireHash,
        objet: ligne.objet,
        corpsSource: ligne.corpsSource,
      },
      data: {
        premierContact,
        corpsHtml: rendu.html,
        corpsTexte: rendu.texte,
        messageId: messageIdEmailManuel(ligne.id),
        modifieLe: new Date(),
      },
    });
    if (n.count !== 1) return echec("apercu_perime");
    await journaliserGeste(tx, "apercu", acteur.id, ligne.id, { exiger: true });
    return null;
  }, OPTIONS_TRANSACTION);
  if (ecrit) return ecrit;

  const pieces = await piecesJoignables(ligne.id);
  return {
    ok: true,
    objet: rendu.objet,
    html: rendu.html,
    pieces,
    empreinte: empreinteApercu(
      // L'empreinte porte sur les colonnes que l'envoi relira.
      ligne.objet,
      rendu.html,
      ligne.destinataireHash,
      pieces.map((p) => p.id),
    ),
    premierContact,
  };
}
