/**
 * Phase 6a — Signature de la LETTRE DE MISSION FORMATEUR (canal B).
 *
 * Deuxième circuit maison après le relevé de connexion, et la même forme : deux
 * signataires, aucun tiers, aucun jeton public. Il en diffère sur un point qui
 * change tout — ici, les deux parties ne sont PAS le même humain.
 *
 * ## Le cadre existait déjà, vide
 *
 * `lettre-mission.tsx` §7 porte depuis toujours deux cadres au stylo : « Pour
 * l'organisme de formation » et « Pour le formateur ». Cette phase ne crée donc
 * pas un circuit, elle donne une preuve réelle à un cadre que rien ne remplissait.
 *
 * ## 🔴 Ce que la lettre engage, et pourquoi la partie « formateur » est stricte
 *
 * La lettre de mission est le contrat de sous-traitance du formateur : périmètre,
 * tarif journalier, confidentialité (5 ans), et l'engagement Qualiopi de
 * l'indicateur 27. Elle NOMME une personne — `data.formateur.nomPrenom` — et une
 * seule. Une signature « formateur » apposée par quelqu'un d'autre que la
 * personne nommée produirait une pièce dont le nom imprimé et l'identité scellée
 * divergent : exactement la contradiction qu'un contrôle relève.
 *
 * ## 🔴 Rattachement : direct depuis le 2026-08-01, indirect avant
 *
 * ⚠️ Ce paragraphe affirmait jusqu'au 2026-08-20 que « `DocumentGenere` ne porte
 * AUCUNE clé vers `Trainer` ». C'est FAUX depuis l'ajout de l'ancre `trainerId`,
 * et c'était le genre d'affirmation qui fait écrire un détour inutile — ou pire,
 * une seconde règle d'autorisation.
 *
 * L'ancre directe `trainerId` PRIME quand elle existe (lettres-CADRE comprises,
 * qui n'ont aucune session). Le détour par la session ne subsiste que pour les
 * lettres legacy dépourvues d'ancre, et il emprunte alors le MÊME chemin que
 * celui qui a imprimé le nom.
 *
 * 🔑 La règle vit dans `documents/signature/mandat-lettre-mission.ts`, partagée
 * avec la route qui remet la pièce au formateur : le droit de LIRE sa lettre est
 * exactement le droit de la signer (`D4-1-A`). Un seul endroit, parce que deux
 * résolveurs pour la même question sont l'endroit où le nom imprimé et le nom
 * autorisé divergent en silence.
 *
 * ⚠️ Conséquence directe : `estMembreDeSession` (l'appartenance de l'émargement,
 * employée par le relevé) NE CONVIENT PAS ici. Un co-formateur ou un assistant
 * est membre de la session sans être le mandataire de la lettre ; le laisser
 * signer apposerait SON identité sous le nom d'un autre.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { estMandataireDeLaLettre } from "@/server/qualiopi/documents/signature/mandat-lettre-mission";
import { requireFormateurAction } from "@/server/formateur/guard";
import { requireAdminWrite, logQualiopiActivity } from "./_guards";
import {
  signerDocument,
  type RefusSignatureDocument,
} from "@/server/qualiopi/documents/signature/document-signature-service";
import { REFUS_PIECE_INTROUVABLE } from "@/server/qualiopi/documents/signature/refus-piece-introuvable";
import type { PartieSignataire } from "@/server/qualiopi/documents/signature/document-signature-hash";
import { partiesRequisesPour } from "@/server/qualiopi/documents/signature/parties-requises";
import {
  champMentionVersionAffichee,
  refusSiMentionPerimee,
} from "@/server/qualiopi/documents/signature/mention-affichee";
import { MENTION_VERSION_DOCUMENT } from "@/server/qualiopi/documents/signature/mentions-document";
import { SignatureStockageError } from "@/server/qualiopi/emargement/storage";
import { apresSignature } from "@/server/qualiopi/documents/signature/apres-signature";
import { contexteRequete } from "@/server/qualiopi/documents/signature/contexte-requete";
import { peutSignerPourOrganisme } from "@/server/qualiopi/documents/signature/garde-engagement";
import { objectionLettreMissionPerimee } from "@/server/qualiopi/formateurs-independants/lettre-mission-perimee";

/**
 * 🔴 Les parties attendues viennent du SSOT, jamais d'une liste locale.
 *
 * Une liste écrite ici divergerait un jour de celle d'un autre circuit, en
 * silence : une pièce déclarée à deux parties d'un côté et à trois de l'autre
 * passerait `signee` à deux signatures sur trois, et le dossier afficherait
 * « lettre de mission signée » sur une lettre que l'organisme n'a jamais
 * contresignée — c'est-à-dire un mandat que personne n'a donné.
 */
const PARTIES_LETTRE: readonly PartieSignataire[] = partiesRequisesPour("lettre_mission") ?? [];

export type RefusLettreMission =
  | RefusSignatureDocument
  | "requete_invalide"
  | "mention_perimee"
  | "role_insuffisant"
  | "stockage"
  | "piece_non_signable_maintenant";

export type ResultatSignatureLettreMission =
  | { ok: true; signatureId: string; statutSignature: "partielle" | "signee" }
  | { ok: false; raison: RefusLettreMission; message: string };

/**
 * ⚠️ Le signataire est authentifié, mais ses arguments ne le sont pas.
 *
 * `methode` entre dans le tuple HACHÉ : une valeur hors énumération y serait
 * scellée définitivement.
 */
const entreeSchema = z.object({
  documentGenereId: z.string().uuid(),
  methode: z.enum(["trace", "papier_scanne", "confirmation_accessible"]),
  imageDataUrl: z.string().max(3_000_000).optional(),
  /** Version de la mention AFFICHÉE par l'écran : absente ou différente, l'action refuse. */
  mentionVersionAffichee: champMentionVersionAffichee,
});

/**
 * Traduit une panne de stockage en refus exploitable.
 *
 * 🔴 `storeSignatureImage` LÈVE quand R2 est absent ou l'écriture ratée, et
 * c'est sa raison d'être : une signature dont l'image n'a pas été écrite est une
 * preuve qui n'existe pas. L'appelant doit REFUSER la signature, jamais la
 * simuler — d'où ce mapping plutôt qu'un `catch` silencieux.
 */
function refusStockage(err: SignatureStockageError): ResultatSignatureLettreMission {
  return {
    ok: false,
    raison: "stockage",
    message: err.imputableAuClient
      ? err.message
      : "La signature n'a pas pu être enregistrée. Réessayez ; en cas d'échec répété, signez la lettre de mission sur papier et versez-la au dossier.",
  };
}

/**
 * Le formateur signe SA lettre de mission depuis son espace authentifié.
 *
 * Le rattachement est vérifié ICI, sur la session, en plus du recoupement que
 * `signerDocument` fait de son côté sur la pièce. Deux contrôles, et ce n'est
 * pas redondant : le premier refuse tôt et STRICTEMENT (seul le mandataire
 * nommé), avec un message qui a du sens pour le formateur ; le second est la
 * garde du service, qui ne fait confiance à aucun appelant mais ne connaît que
 * l'appartenance à la session — plus large que le mandat.
 */
/**
 * 🔴 La MÊME réponse que le service et que les deux autres actions formateur
 * (`REFUS_PIECE_INTROUVABLE`) : un message propre à cette action distinguerait,
 * d'une action à l'autre, une pièce existante d'une pièce inventée.
 *
 * L'unique réponse « introuvable » du côté formateur : identifiant inconnu,
 * pièce d'un autre type ou lettre d'un autre formateur répondent à l'identique.
 */
const LETTRE_INTROUVABLE = REFUS_PIECE_INTROUVABLE;

export async function signerLettreMissionFormateurAction(input: {
  documentGenereId: string;
  methode: "trace" | "papier_scanne" | "confirmation_accessible";
  imageDataUrl?: string;
  mentionVersionAffichee?: string;
}): Promise<ResultatSignatureLettreMission> {
  const formateur = await requireFormateurAction();

  const parse = entreeSchema.safeParse(input);
  if (!parse.success) {
    return {
      ok: false,
      raison: "requete_invalide",
      message: "Cette demande n'est pas valide. Rechargez la page.",
    };
  }
  const donnees = parse.data;

  // 🔴 Le TYPE d'abord. Sans lui, un formateur qui devine un identifiant de pièce
  // apposerait sa signature « formateur » sur la facture ou la convention de la
  // même session : le service ne verrait qu'un formateur autorisé sur la pièce,
  // et la partie « formateur » est acceptable sur d'autres circuits.
  const piece = await prisma.documentGenere.findUnique({
    where: { id: donnees.documentGenereId },
    select: { type: true, numero: true, sessionId: true, trainerId: true, metadata: true },
  });
  if (piece === null || piece.type !== "lettre_mission") {
    return { ...LETTRE_INTROUVABLE };
  }

  // 🔴 L'ancre directe `trainerId` PRIME quand elle existe (pièces émises
  // depuis le 2026-08-01, lettres-CADRE comprises — qui n'ont AUCUNE session) :
  // c'est le rattachement que le générateur a posé en imprimant le nom. Le
  // détour par la session ne subsiste que pour les lettres legacy sans ancre.
  const estMandataire = await estMandataireDeLaLettre(
    { trainerId: piece.trainerId, sessionId: piece.sessionId },
    formateur.trainerId,
  );

  if (!estMandataire) {
    Sentry.captureException(
      new Error("Signature de lettre de mission tentée hors mandat du formateur"),
      {
        tags: { action: "signerLettreMissionFormateurAction:non_mandataire" },
        extra: { documentGenereId: donnees.documentGenereId },
      },
    );
    // Même réponse qu'un identifiant inconnu : la lettre d'un autre formateur
    // ne doit pas se distinguer d'une lettre qui n'existe pas.
    return { ...LETTRE_INTROUVABLE };
  }

  // C4 — une lettre périmée (conditions changées depuis l'émission) ne se signe plus.
  const perimee = await objectionLettreMissionPerimee({
    documentGenereId: donnees.documentGenereId,
    type: piece.type,
    metadata: piece.metadata,
    partie: "formateur",
  });
  if (perimee !== null) {
    return { ok: false, raison: "piece_non_signable_maintenant", message: perimee.message };
  }

  // La mention scellée doit être celle que l'écran a montrée : page périmée, rien n'est écrit.
  const mentionPerimee = refusSiMentionPerimee(
    donnees.mentionVersionAffichee,
    MENTION_VERSION_DOCUMENT,
  );
  if (mentionPerimee !== null) return mentionPerimee;

  try {
    const res = await signerDocument({
      documentGenereId: donnees.documentGenereId,
      porteur: {
        type: "formateur_authentifie",
        trainerId: formateur.trainerId,
        partie: "formateur",
      },
      methode: donnees.methode,
      partiesRequises: PARTIES_LETTRE,
      ...(donnees.imageDataUrl === undefined ? {} : { imageDataUrl: donnees.imageDataUrl }),
      ...(await contexteRequete()),
    });
    if (!res.ok) {
      // Défense en profondeur : le service masque déjà tout refus d'autorisation
      // d'un formateur ; un `porteur_non_autorise` qui remonterait quand même ne
      // doit pas se distinguer d'un identifiant inconnu.
      return res.raison === "porteur_non_autorise" ? { ...LETTRE_INTROUVABLE } : res;
    }
    await apresSignature({
      documentGenereId: donnees.documentGenereId,
      type: "lettre_mission",
      numero: piece.numero,
      statutSignature: res.statutSignature,
      partie: "formateur",
      acteur: { type: "signataire" },
    });
    return { ok: true, signatureId: res.signatureId, statutSignature: res.statutSignature };
  } catch (err) {
    if (err instanceof SignatureStockageError) return refusStockage(err);
    Sentry.captureException(err, { tags: { action: "signerLettreMissionFormateurAction" } });
    throw err;
  }
}

/**
 * L'organisme contresigne la lettre de mission depuis la console.
 *
 * ⚠️ `requireAdminWrite` admet `editor`, et `signerDocument` ne l'admet PAS —
 * contresigner une lettre de mission CONFIE une mission, un tarif et une clause
 * de confidentialité de cinq ans. On refuse donc ICI, avec un message qui dit
 * pourquoi, plutôt que de laisser remonter un `identite_non_resolvable` que
 * personne ne saurait interpréter.
 *
 * ⚠️ Partie `axionia`, PAS `responsable_pedagogique` : les deux sont écrivables
 * par un porteur `organisme_authentifie`, mais elles ne disent pas la même
 * chose. `axionia` engage la personne morale (elle mandate) ; le responsable
 * pédagogique atteste d'un fait pédagogique. Le SSOT tranche — la lettre de
 * mission attend `["formateur", "axionia"]`.
 */
export async function contresignerLettreMissionAction(input: {
  documentGenereId: string;
  methode: "trace" | "papier_scanne" | "confirmation_accessible";
  imageDataUrl?: string;
  mentionVersionAffichee?: string;
}): Promise<ResultatSignatureLettreMission> {
  const session = await requireAdminWrite();
  if (!peutSignerPourOrganisme(session.role)) {
    return {
      ok: false,
      raison: "role_insuffisant",
      message:
        "Contresigner une lettre de mission engage l'organisme : seuls un administrateur ou le dirigeant peuvent le faire.",
    };
  }

  const parse = entreeSchema.safeParse(input);
  if (!parse.success) {
    return {
      ok: false,
      raison: "requete_invalide",
      message: "Cette demande n'est pas valide. Rechargez la page.",
    };
  }
  const donnees = parse.data;

  const piece = await prisma.documentGenere.findUnique({
    where: { id: donnees.documentGenereId },
    select: { type: true, numero: true, metadata: true },
  });
  if (piece === null || piece.type !== "lettre_mission") {
    return { ok: false, raison: "piece_introuvable", message: "Lettre de mission introuvable." };
  }

  // C4 — une lettre périmée ne se contresigne pas.
  const perimee = await objectionLettreMissionPerimee({
    documentGenereId: donnees.documentGenereId,
    type: piece.type,
    metadata: piece.metadata,
    partie: "axionia",
  });
  if (perimee !== null) {
    return { ok: false, raison: "piece_non_signable_maintenant", message: perimee.message };
  }

  // La mention scellée doit être celle que l'écran a montrée : page périmée, rien n'est écrit.
  const mentionPerimee = refusSiMentionPerimee(
    donnees.mentionVersionAffichee,
    MENTION_VERSION_DOCUMENT,
  );
  if (mentionPerimee !== null) return mentionPerimee;

  try {
    const res = await signerDocument({
      documentGenereId: donnees.documentGenereId,
      porteur: {
        type: "organisme_authentifie",
        adminId: session.userId,
        partie: "axionia",
      },
      methode: donnees.methode,
      partiesRequises: PARTIES_LETTRE,
      ...(donnees.imageDataUrl === undefined ? {} : { imageDataUrl: donnees.imageDataUrl }),
      ...(await contexteRequete()),
    });
    if (!res.ok) return res;

    // 🔴 Avant S6a, rien n'était remis ici : la lettre contresignée attendait
    // le rattrapage horaire. L'après-signature commun la remet sur-le-champ.
    await apresSignature({
      documentGenereId: donnees.documentGenereId,
      type: "lettre_mission",
      numero: piece.numero,
      statutSignature: res.statutSignature,
      partie: "axionia",
      acteur: { type: "administrateur", session },
    });

    await logQualiopiActivity({
      action: "qualiopi.lettre_mission.contresignature",
      targetType: "DocumentSignature",
      targetId: res.signatureId,
      changes: { documentGenereId: donnees.documentGenereId, numero: piece.numero },
      session,
    });

    return { ok: true, signatureId: res.signatureId, statutSignature: res.statutSignature };
  } catch (err) {
    if (err instanceof SignatureStockageError) return refusStockage(err);
    Sentry.captureException(err, { tags: { action: "contresignerLettreMissionAction" } });
    throw err;
  }
}
