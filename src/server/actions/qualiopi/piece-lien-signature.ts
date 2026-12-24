/**
 * Émission d'un lien de signature pour une pièce contractuelle (canal A).
 *
 * 🔴 L'identité du signataire est résolue ICI, depuis la BASE, par une action
 * d'administration authentifiée — et figée dans la ligne de jeton. C'est ce qui
 * permet au signataire, non authentifié, de rester conforme à la doctrine du
 * canal maison : au moment de signer, le service relit cette identité en base,
 * jamais dans ce que le formulaire déclare.
 *
 * ⚠️ Aucune identité n'est acceptée en argument, et il ne faut pas en ajouter.
 * Laisser un admin saisir librement le nom et l'adresse du signataire
 * reviendrait à sceller « ce que l'organisme a bien voulu déclarer ». Quand
 * l'identité n'est pas résolvable, on REFUSE en disant ce qui manque — plutôt
 * que d'ouvrir un champ libre qui aurait l'air de fonctionner.
 *
 * ## Ce qui est résolvable aujourd'hui, et ce qui ne l'est pas
 *
 * | Partie | Source | État |
 * | --- | --- | --- |
 * | `client` | `Client.contactNom/Email/Fonction` | ✅ |
 * | `beneficiaire` | `Trainee.prenom/nom/email/fonction` | ✅ |
 * | `financeur` | `DossierFinancement.financeurContact*` | ✅ depuis 2026-07-30 |
 * | `sous_traitant` | `SousTraitant.contact*` | ✅ depuis 2026-07-30 |
 *
 * ⚠️ Les deux derniers étaient refusés jusqu'au 2026-07-30, non par défaut de
 * câblage mais parce que la donnée n'existait pas : `SousTraitant` ne portait que
 * `nom`, `siret`, `nda`, `objetPrestation`, et le financeur n'existait que comme
 * la chaîne `DossierFinancement.financeurNom`. La migration
 * `20260730140000_contacts_signataires_tiers` a ajouté les contacts.
 *
 * 🔴 Le contact du financeur est au grain du DOSSIER, pas de l'OPCO : la personne
 * qui signe une tripartite est celle qui instruit CE dossier-là. Une table
 * `Financeur` globale aurait fait une TROISIÈME représentation du financeur — avec
 * `financeurNom` et `Client.opcoIdentifie` — donc trois sources à synchroniser et
 * une divergence silencieuse possible (nommer un OPCO, faire signer l'autre).
 *
 * ⚠️ Quand un contact manque encore, on REFUSE en disant lequel — jamais un champ
 * libre : saisir soi-même l'identité du signataire reviendrait à sceller « ce que
 * l'organisme a bien voulu déclarer ».
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { PartieSignataire } from "@/server/qualiopi/documents/signature/document-signature-hash";
import {
  emettreLienSignature,
  resoudreIdentite,
  schemaEmissionLien,
} from "@/server/qualiopi/documents/signature/emettre-lien-signature";
import { peutSignerPourOrganisme } from "@/server/qualiopi/documents/signature/garde-engagement";
import { revoquerTokensDocument } from "@/server/qualiopi/documents/signature/token-document";
import { enqueueEmail } from "@/server/queue/queues";
import { cleSalutation } from "@/server/qualiopi/crm/salutation-payload";
import {
  envoyer as envoyerFormateur,
  texteValide,
} from "@/server/qualiopi/formateurs-independants/envois";
import { requireAdminWrite, requireHabilitation, logQualiopiActivity } from "./_guards";
import { peutEngager, MOTIF_REFUS } from "@/server/auth/habilitations";

type Resultat<T> = { data: T } | { error: string };

const entreeSchema = schemaEmissionLien;

/**
 * Émet — ou RÉÉMET — le lien de signature d'une partie sur une pièce.
 *
 * Enveloppe (S6a, b) : authentifie, garde le rôle, puis délègue au service
 * `emettreLienSignature`, qui porte toutes les autres gardes (pièce annulée,
 * SPÉCIMEN, empreinte manquante, partie hors circuit ou déjà signataire,
 * identité résolue en base). Réémettre INVALIDE le lien précédent.
 *
 * 🔴 Retourne le lien EN CLAIR, une seule fois. Il n'est ni stocké ni
 * journalisé : seule son empreinte l'est. Un lien vaut signature.
 */
export async function emettreLienSignatureAction(
  input: z.input<typeof entreeSchema>,
): Promise<Resultat<{ url: string; expiresAt: Date; reemission: boolean }>> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible pendant le build" };
  }
  const session = await requireAdminWrite();
  if (!peutSignerPourOrganisme(session.role)) {
    return {
      error:
        "Émettre un lien de signature engage l'organisme : seuls un administrateur ou le dirigeant peuvent le faire.",
    };
  }
  return emettreLienSignature({ ...input, acteur: { session } });
}

/**
 * Révoque les liens actifs d'une pièce — tous, ou ceux d'une seule partie.
 *
 * Cas d'usage : erreur de destinataire, pièce retirée, demande RGPD.
 */
export async function revoquerLiensSignatureAction(input: {
  documentGenereId: string;
  partie?: PartieSignataire;
  motif: string;
}): Promise<Resultat<{ revoques: number }>> {
  const session = await requireAdminWrite();
  // 🔴 2026-08-21 — neuvième recopie de la paire `super_admin | admin` trouvée
  // dans cet audit. La matrice porte l'acte `revoquer_signature` : les deux
  // listes coïncidaient, et c'est exactement ainsi qu'une recopie survit
  // jusqu'au jour où la matrice bouge sans elle.
  if (!peutEngager(session.role, "revoquer_signature")) {
    return { error: MOTIF_REFUS.revoquer_signature };
  }
  const motif = input.motif.trim();
  if (motif === "") {
    return { error: "Indiquez le motif : sans lui, le registre ne dit rien." };
  }

  const revoques = await revoquerTokensDocument({
    documentGenereId: input.documentGenereId,
    ...(input.partie !== undefined ? { partie: input.partie } : {}),
    motif,
    parAdminId: session.userId,
  });

  await logQualiopiActivity({
    action: "qualiopi.piece.lien_signature.revocation",
    targetType: "DocumentGenere",
    targetId: input.documentGenereId,
    changes: { revoques, motif, ...(input.partie !== undefined ? { partie: input.partie } : {}) },
    session,
  });

  return { data: { revoques } };
}

// ─────────────────────────────────────────────────────────────────────────────
// Envoi du lien de signature PAR E-MAIL
// ─────────────────────────────────────────────────────────────────────────────

const envoiSchema = entreeSchema.extend({
  /** Mot libre de l'admin, inséré tel quel avant le corps standard. */
  messagePersonnalise: z.string().trim().max(2000).optional(),
});

/**
 * Émet le lien de signature ET l'envoie au signataire par e-mail.
 *
 * 🔴 Pourquoi cette action existe (2026-08-01). Le devis avait son envoi
 * (`devis-envoi`, lien de signature en CTA) et la facture le sien — la
 * CONVENTION, non. L'admin devait donc, à CHAQUE convention, cliquer « Lien de
 * signature », copier une URL de 400 caractères et la coller à la main dans sa
 * messagerie. Outre le geste répété (ingérable au-delà de quelques sessions),
 * le client recevait une URL nue : illisible, et indistinguable d'un lien
 * d'hameçonnage. Ici l'adresse vient de la FICHE, le lien est porté par un
 * bouton, et l'URL n'est jamais montrée.
 *
 * ⚠️ Réutilise `emettreLienSignatureAction` plutôt que de recopier ses gardes
 * (rôle, SPÉCIMEN, empreinte manquante, partie hors circuit, partie déjà
 * signataire). Dupliquer des contrôles de sécurité, c'est garantir qu'ils
 * divergeront. Conséquence assumée : comme toute émission, celle-ci RÉVOQUE le
 * lien précédent — l'écran le dit.
 *
 * ⚠️ Si l'enfilement échoue APRÈS création du jeton, on le dit franchement : le
 * lien existe mais n'est pas parti. Réessayer en émettra un nouveau (et
 * invalidera celui-ci), ce qui est sans conséquence puisque personne ne l'a reçu.
 */
export async function envoyerLienSignatureParEmailAction(
  input: z.input<typeof envoiSchema>,
): Promise<Resultat<{ destinataire: string; garePourValidation: boolean; reemission: boolean }>> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible pendant le build" };
  }
  // 🔴 GARDE EN PREMIER (2026-08-15). Elle était posée APRÈS la lecture de la
  // pièce, la résolution de l'identité du signataire et l'émission du lien :
  // un appel non habilité obtenait donc la raison sociale du client, le titre
  // de la session et l'identité du signataire avant d'être refusé — et faisait
  // au passage RÉVOQUER le lien précédent (`emettreLienSignatureAction` réémet).
  // Une garde qui s'exécute après l'effet ne garde rien.
  const session = await requireHabilitation("contresigner");

  const parsed = envoiSchema.safeParse(input);
  if (!parsed.success) return { error: "Entrée invalide." };
  const { documentGenereId, partie, messagePersonnalise } = parsed.data;

  // Contexte de la pièce AVANT émission : si l'adresse manque, autant refuser
  // sans avoir révoqué le lien précédent pour rien.
  const piece = await prisma.documentGenere.findUnique({
    where: { id: documentGenereId },
    select: {
      id: true,
      type: true,
      numero: true,
      clientId: true,
      traineeId: true,
      sousTraitantId: true,
      sessionId: true,
      trainerId: true,
      session: { select: { titreSession: true } },
      client: {
        select: {
          raisonSociale: true,
          contactEmail: true,
          contactCivilite: true,
          contactPrenom: true,
          contactNomFamille: true,
        },
      },
    },
  });
  if (piece === null) return { error: "Pièce introuvable." };

  // 🔴 Un devis ne se relance pas par l'e-mail de convention : aucun jeton, rien en file.
  if (piece.type === "devis") {
    return {
      error:
        "Pour un devis, utilisez « Renvoyer par email » ou « Préparer une relance » sur la fiche du devis.",
    };
  }

  // S6b (d) — le gabarit suit le TYPE de pièce. Le contrat-cadre d'un formateur
  // indépendant (sans organisme rattaché) part par son propre e-mail (F16), et
  // seulement quand ce texte est validé : sinon, rien n'est émis (le lien
  // précédent n'est pas révoqué pour rien). Toute autre pièce garde EXACTEMENT
  // le chemin d'avant : `convention-envoi`, identité sans fiche formateur.
  const contratFormateur =
    piece.type === "contrat_sous_traitance" &&
    partie === "sous_traitant" &&
    piece.sousTraitantId === null &&
    piece.trainerId !== null;
  if (contratFormateur && messagePersonnalise) {
    return {
      error:
        "Le mot personnel n'est pas encore possible pour l'e-mail du contrat aux formateurs : retirez-le, puis renvoyez.",
    };
  }
  if (contratFormateur && !(await texteValide("formateur-contrat-a-signer"))) {
    return {
      error:
        "L'e-mail du contrat aux formateurs n'est pas encore validé : rien n'a été émis ni envoyé.",
    };
  }

  const resolution = await resoudreIdentite(
    partie,
    contratFormateur ? piece : { ...piece, trainerId: null },
  );
  if (!resolution.ok) return { error: resolution.motif };

  const emis = await emettreLienSignatureAction({ documentGenereId, partie });
  if ("error" in emis) return emis;

  if (contratFormateur) {
    const fiche = await prisma.trainer.findUnique({
      where: { id: piece.trainerId as string },
      select: { prenom: true },
    });
    const r = await envoyerFormateur({
      gabarit: "formateur-contrat-a-signer",
      destinataire: resolution.identite.email,
      entityType: "Trainer",
      entityId: piece.trainerId as string,
      payload: {
        ...(fiche?.prenom?.trim() ? { prenom: fiche.prenom.trim() } : {}),
        lien: emis.data.url,
      },
    });
    if (r !== "envoye" && r !== "en-validation") {
      return {
        error:
          "Le lien a bien été émis, mais l'e-mail n'a pas pu partir. Réessayez : un nouveau lien sera émis (celui-ci n'a été reçu par personne).",
      };
    }
    await logQualiopiActivity({
      action: "qualiopi.piece.lien_signature.envoye",
      targetType: "DocumentGenere",
      targetId: documentGenereId,
      changes: {
        numero: piece.numero,
        partie,
        destinataire: resolution.identite.email,
        garePourValidation: r === "en-validation",
      },
      session,
    });
    return {
      data: {
        destinataire: resolution.identite.email,
        garePourValidation: r === "en-validation",
        reemission: emis.data.reemission,
      },
    };
  }

  // Lot S6 — on ne salue le contact de la fiche que s'il est le signataire visé.
  const contactFiche = piece.client?.contactEmail?.trim().toLowerCase();
  const salueContact =
    partie === "client" &&
    !!contactFiche &&
    resolution.identite.email.toLowerCase() === contactFiche;

  let garePourValidation = false;
  try {
    const res = await enqueueEmail(
      "convention-envoi",
      resolution.identite.email,
      "fr",
      {
        signataireNom: resolution.identite.nom,
        clientNom: piece.client?.raisonSociale ?? "",
        ...(salueContact && piece.client
          ? cleSalutation({ ...piece.client, clientNom: piece.client.raisonSociale })
          : {}),
        numero: piece.numero,
        titreFormation: piece.session?.titreSession ?? "",
        signatureUrl: emis.data.url,
        ...(messagePersonnalise ? { messagePersonnalise } : {}),
      },
      {
        sujet: `Convention à signer — ${piece.numero}`,
        entityType: "DocumentGenere",
        entityId: documentGenereId,
        ...(piece.clientId ? { clientId: piece.clientId } : {}),
      },
    );
    garePourValidation = res.garePourValidation === true;
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "envoyerLienSignatureParEmailAction" } });
    return {
      error:
        "Le lien a bien été émis, mais l'e-mail n'a pas pu être mis en file. Réessayez : un nouveau lien sera émis (celui-ci n'a été reçu par personne).",
    };
  }

  await logQualiopiActivity({
    action: "qualiopi.piece.lien_signature.envoye",
    targetType: "DocumentGenere",
    targetId: documentGenereId,
    // 🔴 Le LIEN n'est JAMAIS journalisé : il vaut signature. Seul le
    // destinataire l'est, pour prouver À QUI la pièce a été adressée.
    changes: {
      numero: piece.numero,
      partie,
      destinataire: resolution.identite.email,
      garePourValidation,
    },
    session,
  });

  return {
    data: {
      destinataire: resolution.identite.email,
      garePourValidation,
      reemission: emis.data.reemission,
    },
  };
}
