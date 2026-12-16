/**
 * Les e-mails envoyés À L'ENTITÉ ELLE-MÊME — le cas des entreprises présentées.
 *
 * ── Pourquoi un lecteur de plus, à côté de `lireEmailsAdressesA` ───────────
 * `emails-de-la-personne.ts` lit par ADRESSE, sans regarder le rattachement :
 * c'est ce qu'il faut pour l'historique d'une personne, dont les courriers
 * partent de formulaires différents (dossier, candidature). Ici, c'est l'inverse.
 * Une entreprise PRÉSENTÉE n'est pas une personne du réseau : sur la clé de sa
 * présentation (`PresentationEntreprise` / id), le journal porte AUSSI des
 * courriers qui ne la concernent pas — l'accusé de réception de l'apporteur, les
 * alertes internes d'Axion. Lire par adresse seule les ferait apparaître sur la
 * carte de l'entreprise, ou pire : deux entreprises présentées par la même
 * personne (même contact) se verraient l'une l'autre.
 *
 * On croise donc les DEUX conditions, dans une seule requête :
 *   · la ligne est rattachée à CETTE entité (`entityType` + `entityId`) ;
 *   · elle est adressée à l'adresse de SON contact.
 *
 * ⚠️ L'adresse du contact est CHIFFRÉE en base (`encryptPii`) : l'appelant
 * fournit celle qu'il a déjà déchiffrée (`PresentationVue.personneEmail`, lu par
 * `decryptPii`). Une comparaison SQL sur le chiffré ne rendrait jamais rien, et
 * la carte paraîtrait simplement vide — sans la moindre erreur.
 *
 * ── La panne se dit, elle ne casse pas la page ────────────────────────────
 * Le journal peut être illisible (base absente, table pas encore migrée). Une
 * page d'entreprises présentées ne doit pas mourir pour un bloc d'historique :
 * chaque entrée rendue porte `panne`, et l'écran écrit « illisible » au lieu de
 * faire croire à une boîte vide. Même contrat que `panne` du composant partagé.
 *
 * Lecture seule, ni session ni "use server".
 */

import { GABARITS_INTERNES } from "@/features/dossier-client/gabarits-internes";

import { prisma } from "@/lib/prisma";

import {
  LIMITE_EMAILS_FICHE,
  normaliserAdresses,
  type EmailDeLaFiche,
} from "./emails-de-la-personne";

/** Une entité dont on veut l'historique, et l'adresse de son contact (déjà déchiffrée). */
export interface EntiteEtSonAdresse {
  id: string;
  adresse: string | null | undefined;
}

/** Ce qu'une carte affiche pour UNE entité : les lignes, les adresses lues, et les deux réserves. */
export interface EmailsDEntite {
  emails: EmailDeLaFiche[];
  /** Les adresses comparées, normalisées : affichées, et proposées en filtre du journal. */
  adresses: string[];
  /** La limite a mordu pour CETTE entité : l'écran le dit. */
  tronque: boolean;
  /** Le journal est illisible : la carte le dit, elle ne fait pas croire à une boîte vide. */
  panne: boolean;
}

/** Aucune ligne lue, aucune adresse : l'entrée d'une entité qu'on n'a pas pu adresser. */
function entreeVide(adresses: string[]): EmailsDEntite {
  return { emails: [], adresses, tronque: false, panne: false };
}

/**
 * Les e-mails rattachés à chacune de ces entités ET adressés à son adresse.
 *
 * Rend une entrée pour CHAQUE entité demandée, même sans adresse et même sans
 * ligne : une carte doit pouvoir dire « aucun e-mail » plutôt que de rester
 * muette — l'absence de bloc et l'absence d'envoi ne se confondent pas.
 *
 * Une entité sans adresse n'est pas interrogée (une `in: []` mal écrite rend
 * tout) ; s'il n'y a aucune adresse du tout, aucune requête n'est faite.
 *
 * `limite` borne ce que chaque entité montre. Le plafond est appliqué APRÈS la
 * lecture, en mémoire : `take` compte des lignes, pas des entités — une seule
 * requête ne sait pas dire « cinquante par entité ». La requête reste bornée par
 * les identifiants et les adresses demandés, et une présentation ne reçoit que
 * quelques courriers.
 */
export async function lireEmailsDesEntites(
  typeEntite: string,
  entites: ReadonlyArray<EntiteEtSonAdresse>,
  limite: number = LIMITE_EMAILS_FICHE,
): Promise<Map<string, EmailsDEntite>> {
  const parEntite = new Map<string, EmailsDEntite>();
  const adresseDe = new Map<string, string>();
  for (const e of entites) {
    const [adresse] = normaliserAdresses([e.adresse]);
    if (adresse) adresseDe.set(e.id, adresse);
    parEntite.set(e.id, entreeVide(adresse ? [adresse] : []));
  }
  if (adresseDe.size === 0) return parEntite;

  try {
    const lignes = await prisma.emailLog.findMany({
      where: {
        entityType: typeEntite,
        entityId: { in: [...adresseDe.keys()] },
        recipient: { in: [...new Set(adresseDe.values())] },
        // Les gabarits internes partent vers la boîte d'alertes d'Axion, jamais
        // vers l'entreprise : rattachés à sa présentation, ils n'en sont pas moins
        // des courriers qui ne la concernent pas.
        template: { notIn: [...GABARITS_INTERNES] },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        template: true,
        recipient: true,
        status: true,
        bounceType: true,
        createdAt: true,
        sentAt: true,
        dueAt: true,
        error: true,
        entityType: true,
        entityId: true,
        contenu: { select: { subject: true, attachmentNames: true } },
      },
    });

    for (const l of lignes) {
      const entree = l.entityId === null ? undefined : parEntite.get(l.entityId);
      if (!entree) continue;
      // Le filtre par destinataire est refait ICI, entité par entité : la requête
      // ramasse les adresses de toutes les entités demandées, et l'accusé de
      // l'apporteur porte la même clé que la prise de contact de l'entreprise.
      const [destinataire] = normaliserAdresses([l.recipient]);
      if (destinataire !== entree.adresses[0]) continue;
      entree.emails.push({
        id: l.id,
        template: l.template,
        objet: l.contenu?.subject ?? null,
        destinataire: l.recipient,
        piecesJointes: l.contenu?.attachmentNames ?? [],
        status: l.status,
        bounceType: l.bounceType,
        date: l.sentAt ?? l.createdAt,
        dueAt: l.dueAt,
        error: l.error,
        entityType: l.entityType,
        entityId: l.entityId,
      });
    }
  } catch {
    // Le journal est illisible : on le DIT (l'entrée porte `panne`), on ne lève
    // pas — une page d'entreprises présentées reste consultable sans historique.
    for (const entree of parEntite.values()) entree.panne = true;
    return parEntite;
  }

  for (const entree of parEntite.values()) {
    if (entree.emails.length > limite) {
      entree.emails = entree.emails.slice(0, limite);
      entree.tronque = true;
    }
  }
  return parEntite;
}
