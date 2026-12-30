/**
 * Qualiopi — Server Actions : corbeille de validation des emails (F60).
 *
 * Approuver un email l'envoie RÉELLEMENT. C'est la seule action de ce fichier
 * qui produit un effet visible par un tiers, et elle est irréversible : un email
 * parti ne se rappelle pas. D'où deux précautions :
 *   - `requireAdminWrite()` comme partout, mais surtout une transition d'état
 *     STRICTE — on ne peut approuver que depuis `a_valider`, jamais depuis
 *     `envoye`. Sans ça, un double-clic enverrait deux fois le même message ;
 *   - `bypassValidation: true` à la remise en file, sinon l'email approuvé
 *     retomberait dans la corbeille et bouclerait indéfiniment.
 *
 * Pattern EXACT des autres actions Qualiopi : requireAdminWrite + Zod safeParse
 * + ActionResult<T> + logQualiopiActivity.
 */

"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminWrite, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { enqueueEmail, sonderEnvoiOutboxAvecLien } from "@/server/queue/queues";
import { tracerConvocationApprouvee } from "@/server/qualiopi/notifications/notifications-service";
import { cleTacheOutbox, MiseEnFileIncertaine } from "@/server/email/outbox-en-cours";
import type { MotifRetenue } from "@/server/email/suppression";
import type { EmailJobName } from "@/server/queue/types";
import { estSuperAdmin } from "@/server/auth/habilitations";
import { gabaritEnSommeil, MESSAGE_EMAIL_EN_SOMMEIL } from "@/server/qualiopi/financements/sommeil";
import { refusGabaritFormateur, refusRetenueEspaceClient } from "@/server/email/outbox-policy";
import { refusPromesseIndemnite } from "@/server/qualiopi/formateurs-independants/paiement/garde-promesse-indemnite";
import {
  refusGestePiecePdf,
  refusReglagePiecePdf,
} from "@/server/qualiopi/emails/outbox-piece-pdf";
import { preparerApercuOutbox } from "@/server/actions/qualiopi/email-outbox-apercu";
import { chargeApprouvee, objetApprouve } from "@/server/qualiopi/emails/outbox-charge";
import {
  GABARITS_AVEC_LIEN_SIGNATURE,
  masquerLienSignaturePayload,
} from "@/server/email/masquer-lien-signature-payload";
import { revoquerJetonPrecis } from "@/server/qualiopi/documents/signature/token-document";
import { ligneDuLien } from "@/server/qualiopi/documents/signature/lien-precedent";
import {
  EnvoiOccupe,
  type SondeDejaFait,
  envoyerAvecLienALEnvoi,
} from "@/server/qualiopi/documents/signature/lien-a-l-envoi";
import * as Sentry from "@sentry/nextjs";
import { AccesRefuse, exigerAccesEchanges } from "@/features/dossier-client/acces";
import {
  echangesExigesPar,
  NATURE_EMAIL_GARDE,
  type EchangesExigesPar,
} from "@/server/qualiopi/emails/outbox-devis";
import type { Prisma } from "../../../../prisma/generated/client";

type ActionResult<T> = { data: T } | { error: string };

function estStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") === true;
}

/** Message de refus si le geste exige l'accès aux échanges et que la session ne l'a pas. */
async function refusHorsEchanges(
  exige: EchangesExigesPar | null,
  phrase: (nature: string) => string,
): Promise<string | null> {
  if (exige === null) return null;
  try {
    await exigerAccesEchanges(() => phrase(NATURE_EMAIL_GARDE[exige]));
    return null;
  } catch (err) {
    if (err instanceof AccesRefuse) return err.message;
    throw err;
  }
}

/**
 * Gardes d'un réglage d'envoi (le poser ou le retirer). Un gabarit nommé suit la règle de sa
 * validation. Une règle générale (`template: null`) qui lève la relecture touche aussi les
 * devis : même accès exigé.
 */
async function refusReglageGarde(
  template: string | null,
  leveLaRelecture: boolean,
): Promise<string | null> {
  if (template !== null) {
    return refusHorsEchanges(
      echangesExigesPar(template, {}),
      (nature) => `Le réglage d'un e-mail ${nature} est réservé à Williams et aux administrateurs.`,
    );
  }
  if (!leveLaRelecture) return null;
  return refusHorsEchanges(
    "devis",
    () =>
      "Une règle générale qui lève la relecture touche les devis : elle est réservée à Williams et aux administrateurs.",
  );
}

const approuverSchema = z.object({
  id: z.string().uuid(),
  /** Sujet éventuellement corrigé par l'admin. Vide = on garde celui d'origine. */
  sujet: z.string().trim().min(1).max(300).optional(),
  /** Bloc de texte libre inséré dans le corps. Vide = aucun ajout. */
  messagePersonnalise: z.string().trim().max(4000).optional(),
});

/**
 * I2-3 — l'aperçu de la file « à valider ». Rien n'est écrit, mais il montre ce qui partira :
 * mêmes droits que l'approbation (droit d'écriture, gabarits formateur réservés au super-admin,
 * accès aux échanges pour un devis ou un suivi de rendez-vous). Le rendu est dans `email-outbox-apercu.ts`.
 */
export async function apercuEmailEnAttenteAction(
  input: Parameters<typeof preparerApercuOutbox>[0],
): ReturnType<typeof preparerApercuOutbox> {
  const session = await requireAdminWrite();
  return preparerApercuOutbox(input, session.role);
}

/**
 * Approuve un email en attente ET l'envoie.
 *
 * La mise à jour conditionnelle (`updateMany` sur `statut: "a_valider"`) sert de
 * verrou : si deux onglets approuvent en même temps, le second ne trouve plus la
 * ligne dans l'état attendu et s'arrête sans réenvoyer.
 */
export async function approuverEmailAction(
  input: z.infer<typeof approuverSchema>,
): Promise<ActionResult<{ id: string; envoye: boolean; dejaFait?: boolean }>> {
  if (estStub()) return { error: "Indisponible pendant le build" };
  const session = await requireAdminWrite();
  const parsed = approuverSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données invalides" };
  }
  const v = parsed.data;

  const email = await prisma.emailOutbox.findUnique({
    where: { id: v.id },
    select: {
      id: true,
      template: true,
      recipient: true,
      locale: true,
      payload: true,
      sujet: true,
      statut: true,
      clientId: true,
      entityType: true,
      entityId: true,
      attachments: true,
      jobId: true,
    },
  });
  if (!email) return { error: "Email introuvable" };
  // L9b — e-mail en sommeil : refus AVANT le verrou. Rien n'est écrit ni envoyé, la ligne reste « à valider ».
  if (gabaritEnSommeil(email.template)) return { error: MESSAGE_EMAIL_EN_SOMMEIL };
  const refusFormateur = refusGabaritFormateur(email.template, estSuperAdmin(session.role));
  if (refusFormateur) return { error: refusFormateur };
  if (email.statut !== "a_valider") {
    return { error: `Cet email a déjà été traité (statut : ${email.statut}).` };
  }

  // B3-S1, I2-3 — un devis (avec ou sans lien), un exemplaire signé ou un suivi de
  // rendez-vous engage le dossier client : écrire dans la console ne suffit pas, il faut l'accès aux échanges, comme pour
  // l'aperçu. AVANT le verrou et avant tout jeton.
  const horsEchanges = await refusHorsEchanges(
    echangesExigesPar(email.template, email.payload),
    (nature) =>
      `La validation d'un e-mail ${nature} est réservée à Williams et aux administrateurs.`,
  );
  if (horsEchanges) return { error: horsEchanges };

  // Facture et convention : approuver demande le droit d'ouvrir leur PDF.
  const refusPdf = refusGestePiecePdf(email.template, session.role);
  if (refusPdf) return { error: refusPdf };

  // L8-5 — une indemnité annoncée doit d'abord être écrite : refus AVANT le verrou.
  const refusPromesse = await refusPromesseIndemnite(email);
  if (refusPromesse) return { error: refusPromesse };

  // Verrou : seule la première approbation passe.
  const verrou = await prisma.emailOutbox.updateMany({
    where: { id: v.id, statut: "a_valider" },
    data: {
      statut: "approuve",
      approuveAt: new Date(),
      approuveById: session.userId,
      ...(v.sujet !== undefined ? { sujet: v.sujet } : {}),
      ...(v.messagePersonnalise !== undefined
        ? { messagePersonnalise: v.messagePersonnalise }
        : {}),
    },
  });
  if (verrou.count === 0) {
    return { error: "Cet email vient d'être traité par ailleurs." };
  }

  // Le message personnalisé rejoint la charge utile : c'est le template qui
  // décide où l'insérer, pas cette action.
  const payload = chargeApprouvee(email.payload, v.messagePersonnalise);

  const sujetAImposer = objetApprouve(v.sujet, email.sujet, {
    template: email.template,
    payload,
  });

  const attachments = Array.isArray(email.attachments)
    ? (email.attachments as Array<{ filename: string; r2Key: string; contentType?: string }>)
    : undefined;

  // `enqueueEmail` peut lever (Redis coupé en cours d'appel) : sans ce filet, la
  // ligne resterait en `approuve` — le même tombeau, par une autre porte.
  let res: { enqueued: boolean; retenu?: MotifRetenue; dejaEnFile?: boolean };
  try {
    const resultat = await envoyerAvecLienALEnvoi({
      ligne: {
        id: email.id,
        template: email.template,
        recipient: email.recipient,
        entityType: email.entityType ?? "",
        entityId: email.entityId ?? "",
        pieceJointeCle: attachments?.[0]?.r2Key ?? null,
      },
      payload,
      acteur: { session },
      // OUT-1 : sonde sous le verrou du devis, AVANT tout jeton : un envoi déjà fait ou en file
      // ne forge aucun lien neuf (il révoquerait celui que porte l'e-mail déjà en file).
      sonder: async (): Promise<SondeDejaFait<Awaited<ReturnType<typeof enqueueEmail>>> | null> => {
        const sonde = await sonderEnvoiOutboxAvecLien(cleTacheOutbox(email.id));
        return sonde.dejaFait
          ? { verdict: { enqueued: true, dejaEnFile: true }, urlEnFile: sonde.urlEnFile }
          : null;
      },
      // Ne lève QUE si l'e-mail n'est pas parti : rien après l'enfilage ne doit remonter.
      enfiler: async (payloadFinal) => {
        // Le retour est rendu à l'enveloppe, qui lit `enqueued`.
        return enqueueEmail(
          email.template as EmailJobName,
          email.recipient,
          email.locale === "en" ? "en" : "fr",
          payloadFinal,
          {
            // 🔴 INDISPENSABLE : sans lui, l'email approuvé serait re-garé et la
            // corbeille se remplirait d'elle-même à l'infini.
            bypassValidation: true,
            // OUT-1 : une seule tâche possible par ligne de corbeille (`outbox-<id>`).
            cleOutbox: cleTacheOutbox(email.id),
            // Lot 2 (2026-09-02) : l'objet corrigé par l'admin traverse enfin la file.
            // Il était persisté, journalisé « modifié », puis jeté : le worker
            // recalculait l'objet du gabarit. On ne force que s'il a CHANGÉ — un
            // objet inchangé (ou le nom technique d'un vieux garage) laisse le
            // gabarit décider, comme avant.
            ...(sujetAImposer !== undefined ? { sujetForce: sujetAImposer } : {}),
            ...(email.entityType ? { entityType: email.entityType } : {}),
            ...(email.entityId ? { entityId: email.entityId } : {}),
            ...(attachments && attachments.length > 0 ? { attachments } : {}),
          },
        );
      },
    });
    if (resultat.type === "refus") {
      // L'e-mail ne peut plus partir (devis annulé, signé…). Écriture CONDITIONNELLE : seule une
      // ligne encore `approuve` (celle de notre verrou) devient refusée ; jamais un `envoye`/`refuse`.
      const refus = await prisma.emailOutbox.updateMany({
        where: { id: v.id, statut: "approuve" },
        data: { statut: "refuse", refuseAt: new Date(), refuseMotif: resultat.motif },
      });
      if (refus.count === 1) {
        // Gabarit et motif seulement : ni adresse, ni lien, ni payload.
        // La ligne est déjà refusée : un journal en panne ne doit ni masquer le motif ni
        // sauter la revalidation. Sentry reçoit un libellé fixe, le gabarit et le nom de classe.
        try {
          await logQualiopiActivity({
            action: "email.outbox.refus_auto",
            targetType: "EmailOutbox",
            targetId: v.id,
            changes: { template: email.template, motif: resultat.motif },
            session,
          });
        } catch (errJournal) {
          Sentry.captureException(new Error("Journal du refus automatique impossible"), {
            tags: {
              action: "approuverEmailAction",
              template: email.template,
              cause: errJournal instanceof Error ? errJournal.name : "inconnue",
            },
          });
        }
      }
      revalidatePath("/[locale]/(admin)/[adminPrefix]/qualiopi/emails", "page");
      return { error: resultat.motif };
    }
    res = resultat.res;
  } catch (err) {
    // OUT-1 : issue inconnue (la file n'a pas répondu). L'e-mail est peut-être parti : on NE
    // remet PAS la ligne « à valider » (une 2e approbation enverrait un doublon). Le balayage
    // horaire tranche d'après le journal et alerte. Libellé fixe : ni adresse, ni lien, ni payload.
    if (err instanceof MiseEnFileIncertaine) {
      Sentry.captureException(new Error("Envoi approuvé : mise en file sans réponse"), {
        tags: { action: "approuverEmailAction", template: email.template, cause: err.name },
      });
      revalidatePath("/[locale]/(admin)/[adminPrefix]/qualiopi/emails", "page");
      return {
        error:
          "L'envoi n'a pas pu être confirmé. Ne l'approuvez pas de nouveau : vérifiez dans E-mails envoyés.",
      };
    }
    await prisma.emailOutbox.updateMany({
      where: { id: v.id, statut: "approuve" },
      data: { statut: "a_valider", approuveAt: null, approuveById: null },
    });
    if (err instanceof EnvoiOccupe) {
      return { error: "Cet e-mail est déjà en cours d'envoi. Réessayez dans un instant." };
    }
    return { error: "L'envoi a échoué : l'email est retourné dans la corbeille, réessayez." };
  }

  // 🔴 Contre-vérification 2026-07-26. La transition `a_valider → approuve` est
  // commitée AVANT la mise en file. Si celle-ci échoue — Redis injoignable —
  // la ligne restait bloquée en `approuve` : invisible de la liste « en
  // attente », invisible de « traités », ré-approbation refusée, refus
  // impossible, aucun sweeper. Un état TOMBEAU : l'email n'était ni envoyé, ni
  // garé, ni rejouable.
  //
  // On remet donc en `a_valider` : l'email retourne dans la corbeille, l'admin
  // le voit et peut réessayer. Perdre un email en silence est le seul défaut
  // qu'une corbeille de validation n'a pas le droit d'avoir.
  if (res.enqueued) {
    // B2a — UNE seule écriture : le statut ET le payload masqué. La file a reçu le vrai lien
    // (lu avant le masquage) ; la base garde la forme masquée. Si la mise en file avait
    // échoué, on ne serait pas ici : rien n'est masqué.
    const masque = masquerLienSignaturePayload(email.template, email.payload);
    const marque = await prisma.emailOutbox.updateMany({
      where: { id: v.id, statut: "approuve" },
      data: {
        statut: "envoye",
        envoyeAt: new Date(),
        ...(masque.modifie ? { payload: masque.payload as Prisma.InputJsonValue } : {}),
      },
    });
    // La convocation d'un stagiaire (pas la copie à l'entreprise, au même gabarit).
    if (
      email.template === "qualiopi-convocation" &&
      email.entityType === "Enrollment" &&
      email.entityId &&
      payload["copieEntreprise"] !== true
    ) {
      await tracerConvocationApprouvee({
        enrollmentId: email.entityId,
        numeroSession: payload["numeroSession"],
        r2Keys: (attachments ?? []).map((a) => a.r2Key),
        instant: new Date(),
      });
    }
    if (marque.count === 0) {
      // OUT-1 : la ligne n'est plus « approuvé » (le balayage l'a déjà tranchée) : rien à écraser.
      Sentry.captureMessage("Envoi approuvé : la ligne n'était plus « approuvé » à l'écriture", {
        level: "warning",
        tags: { action: "approuverEmailAction", template: email.template },
      });
    }
  } else if (res.retenu !== undefined) {
    // 🔴 2026-09-02 — liste de suppression. L'adresse a rebondi dur (ou la
    // personne s'est désabonnée d'un envoi marketing) : renvoyer l'email en
    // corbeille sans un mot ferait ré-approuver le même envoi vers la même
    // adresse morte, indéfiniment. On le REFUSE, avec le motif écrit là où
    // l'admin le lira, et on le lui dit tout de suite.
    const motif =
      res.retenu === "rebond_dur"
        ? `Envoi retenu automatiquement : cette adresse a déjà rebondi définitivement (rebond dur). ` +
          `Corriger l'adresse dans la fiche du client, puis ré-émettre l'envoi depuis son écran d'origine.`
        : res.retenu === "oppose"
          ? `Envoi retenu automatiquement : cette personne s'est opposée aux sollicitations commerciales.`
          : `Envoi retenu automatiquement : cette personne s'est désabonnée des envois marketing.`;
    // B2a — l'e-mail n'est jamais parti : même traitement qu'un refus manuel (lien masqué
    // dans la MÊME écriture, puis révocation du seul jeton du lien).
    const masque = masquerLienSignaturePayload(email.template, email.payload);
    const refus = await prisma.emailOutbox.updateMany({
      where: { id: v.id, statut: "approuve" },
      data: {
        statut: "refuse",
        refuseAt: new Date(),
        refuseMotif: motif,
        ...(masque.modifie ? { payload: masque.payload as Prisma.InputJsonValue } : {}),
      },
    });
    // Garde : on ne révoque que si CETTE écriture a bien refusé la ligne. Si elle rend 0
    // (ligne déjà repartie ailleurs), le lien a pu être reçu : aucune révocation.
    const rev =
      refus.count === 1
        ? await revoquerLienNonEnvoye(email.template, email.payload, session.userId)
        : { revoques: 0, echec: false };
    await logQualiopiActivity({
      action: "email.outbox.retenu",
      targetType: "EmailOutbox",
      targetId: v.id,
      changes: {
        template: email.template,
        retenu: res.retenu,
        jetonsRevoques: rev.revoques,
        ...(rev.echec ? { revocationEchouee: true } : {}),
      },
      session,
    });
    return { error: motif };
  } else {
    await prisma.emailOutbox.updateMany({
      where: { id: v.id, statut: "approuve" },
      data: { statut: "a_valider", approuveAt: null, approuveById: null },
    });
  }

  await logQualiopiActivity({
    action: "email.outbox.approuver",
    targetType: "EmailOutbox",
    targetId: v.id,
    changes: {
      template: email.template,
      // JRN-1 : jamais d'adresse dans le journal ; `targetId` retrouve la ligne.
      sujetModifie: v.sujet !== undefined && v.sujet !== email.sujet,
      messageAjoute: Boolean(v.messagePersonnalise),
      envoye: res.enqueued,
      ...(res.dejaEnFile === true ? { dejaFait: true } : {}),
    },
    session,
  });

  revalidatePath("/[locale]/(admin)/[adminPrefix]/qualiopi/emails", "page");
  return {
    data: {
      id: v.id,
      envoye: res.enqueued,
      ...(res.dejaEnFile === true ? { dejaFait: true } : {}),
    },
  };
}

/**
 * B2a — révoque LE jeton du lien que portait un e-mail qui ne partira jamais, et lui seul.
 *
 * Le lien est lu dans le payload (`signatureUrl`), la ligne de jeton retrouvée par son
 * empreinte, et révoquée seulement si elle est encore vivante. Sans lien, ou jeton introuvable,
 * déjà révoqué ou expiré : rien ne bouge. Un jeton plus récent de la même pièce (renvoi depuis
 * la fiche) ou d'une autre partie n'est jamais touché. Ne lève jamais : un échec ne doit pas
 * empêcher le refus, mais il est signalé (Sentry sans donnée personnelle, journal).
 */
async function revoquerLienNonEnvoye(
  template: string,
  payload: unknown,
  parAdminId: string,
): Promise<{ revoques: number; echec: boolean }> {
  if (!GABARITS_AVEC_LIEN_SIGNATURE.includes(template)) return { revoques: 0, echec: false };
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    return { revoques: 0, echec: false };
  }
  const lien = (payload as Record<string, unknown>)["signatureUrl"];
  if (typeof lien !== "string") return { revoques: 0, echec: false };
  try {
    const jeton = await ligneDuLien(lien);
    if (jeton === null || jeton.revokedAt !== null) return { revoques: 0, echec: false };
    const revoques = await revoquerJetonPrecis({
      tokenId: jeton.id,
      motif: "E-mail refusé en corbeille — lien jamais envoyé",
      parAdminId,
    });
    return { revoques, echec: false };
  } catch (err) {
    // Jamais l'erreur brute : elle peut citer la requête. Le gabarit et la classe suffisent.
    Sentry.captureException(new Error("Révocation du jeton impossible (refus en corbeille)"), {
      tags: {
        action: "refuserEmailAction",
        template,
        cause: err instanceof Error ? err.name : "inconnue",
      },
    });
    console.warn("[email-outbox] refus : révocation du jeton impossible");
    return { revoques: 0, echec: true };
  }
}

const refuserSchema = z.object({
  id: z.string().uuid(),
  motif: z.string().trim().min(1).max(1000),
});

/**
 * Refuse un email : il ne partira jamais.
 *
 * Le motif est OBLIGATOIRE. Un refus sans raison est indistinguable d'un oubli
 * six mois plus tard, et c'est précisément ce qu'un auditeur demanderait sur une
 * relance non envoyée.
 */
export async function refuserEmailAction(
  input: z.infer<typeof refuserSchema>,
): Promise<ActionResult<{ id: string; jetonsRevoques: number }>> {
  if (estStub()) return { error: "Indisponible pendant le build" };
  const session = await requireAdminWrite();
  const parsed = refuserSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Un motif de refus est requis." };
  }
  const v = parsed.data;

  const ligne = await prisma.emailOutbox.findUnique({
    where: { id: v.id },
    select: { template: true, payload: true, entityType: true, entityId: true },
  });
  // Ligne illisible : on ne sait pas quoi garder, on n'écrit rien.
  if (!ligne) return { error: "Cet email a déjà été traité." };
  // Mêmes gardes que l'approbation : refuser décide aussi du sort de l'e-mail et de son lien.
  const refusFormateur = refusGabaritFormateur(ligne.template, estSuperAdmin(session.role));
  if (refusFormateur) return { error: refusFormateur };
  const refusPdf = refusGestePiecePdf(ligne.template, session.role);
  if (refusPdf) return { error: refusPdf };
  const horsEchanges = await refusHorsEchanges(
    echangesExigesPar(ligne.template, ligne.payload),
    (nature) => `Le refus d'un e-mail ${nature} est réservé à Williams et aux administrateurs.`,
  );
  if (horsEchanges) return { error: horsEchanges };

  // B2a — un e-mail refusé ne part jamais : son lien est un lien vivant que personne n'a reçu.
  // Le masquage est écrit dans la MÊME mise à jour que le refus ; le jeton du lien (et lui
  // seul) est révoqué ensuite.
  const masque = masquerLienSignaturePayload(ligne.template, ligne.payload);
  const res = await prisma.emailOutbox.updateMany({
    where: { id: v.id, statut: "a_valider" },
    data: {
      statut: "refuse",
      refuseAt: new Date(),
      refuseMotif: v.motif,
      ...(masque.modifie ? { payload: masque.payload as Prisma.InputJsonValue } : {}),
    },
  });
  if (res.count === 0) return { error: "Cet email a déjà été traité." };

  const rev = await revoquerLienNonEnvoye(ligne.template, ligne.payload, session.userId);

  await logQualiopiActivity({
    action: "email.outbox.refuser",
    targetType: "EmailOutbox",
    targetId: v.id,
    changes: {
      motif: v.motif,
      jetonsRevoques: rev.revoques,
      ...(rev.echec ? { revocationEchouee: true } : {}),
    },
    session,
  });

  revalidatePath("/[locale]/(admin)/[adminPrefix]/qualiopi/emails", "page");
  return { data: { id: v.id, jetonsRevoques: rev.revoques } };
}

const reglageSchema = z.object({
  scope: z.enum(["global", "client"]),
  clientId: z.string().uuid().nullable().optional(),
  /** `null` = la règle vaut pour toutes les natures d'email de cette portée. */
  template: z.string().max(60).nullable().optional(),
  mode: z.enum(["auto", "validation"]),
});

/**
 * Pose ou remplace une règle d'automatisation.
 *
 * `upsert` sur la clé (scope, clientId, template) : régler deux fois le même
 * périmètre doit corriger la règle, pas en empiler une seconde qui rendrait la
 * résolution non déterministe.
 */
export async function definirReglageEmailAction(
  input: z.infer<typeof reglageSchema>,
): Promise<ActionResult<{ id: string }>> {
  if (estStub()) return { error: "Indisponible pendant le build" };
  const session = await requireAdminWrite();
  const parsed = reglageSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données invalides" };
  }
  const v = parsed.data;

  if (v.scope === "client" && !v.clientId) {
    return { error: "Un réglage par client exige de désigner le client." };
  }
  const clientId = v.scope === "client" ? (v.clientId ?? null) : null;
  const template = v.template ?? null;
  const refusRetenue = refusRetenueEspaceClient(template, v.mode);
  if (refusRetenue) return { error: refusRetenue };
  const refusFormateur = refusGabaritFormateur(template, estSuperAdmin(session.role));
  if (refusFormateur) return { error: refusFormateur };
  const refusGarde = await refusReglageGarde(template, v.mode === "auto");
  if (refusGarde) return { error: refusGarde };
  const refusPdf = refusReglagePiecePdf(template, v.mode === "auto", session.role);
  if (refusPdf) return { error: refusPdf };

  // `upsert` sur une clé composite dont deux membres sont nullables n'est pas
  // exprimable en Prisma 5 : le type d'entrée exige des non-null. On fait donc
  // le recherche-puis-écrit à la main. L'index unique
  // `NULLS NOT DISTINCT` reste la garantie d'unicité côté base — c'est lui qui
  // empêche deux règles concurrentes sur le même périmètre, pas ce code.
  const existante = await prisma.emailAutomationSetting.findFirst({
    where: { scope: v.scope, clientId, template },
    select: { id: true },
  });
  const ligne = existante
    ? await prisma.emailAutomationSetting.update({
        where: { id: existante.id },
        data: { mode: v.mode },
        select: { id: true },
      })
    : await prisma.emailAutomationSetting.create({
        data: { scope: v.scope, clientId, template, mode: v.mode },
        select: { id: true },
      });

  await logQualiopiActivity({
    action: "email.reglage.definir",
    targetType: "EmailAutomationSetting",
    targetId: ligne.id,
    changes: { scope: v.scope, clientId, template, mode: v.mode },
    session,
  });

  revalidatePath("/[locale]/(admin)/[adminPrefix]/qualiopi/emails", "page");
  return { data: { id: ligne.id } };
}

/** Retire une règle : le périmètre concerné retombe sur la règle plus générale. */
export async function supprimerReglageEmailAction(input: {
  id: string;
}): Promise<ActionResult<{ id: string }>> {
  if (estStub()) return { error: "Indisponible pendant le build" };
  const session = await requireAdminWrite();
  const parsed = z.object({ id: z.string().uuid() }).safeParse(input);
  if (!parsed.success) return { error: "Données invalides" };
  // L-ENV (P6) : retirer une règle qui nomme un gabarit formateur indépendant est réservé
  // au super-admin, comme la poser.
  const regle = await prisma.emailAutomationSetting.findUnique({
    where: { id: parsed.data.id },
    select: { template: true, mode: true },
  });
  if (!regle) return { error: "Règle introuvable" };
  const refusFormateur = refusGabaritFormateur(regle.template, estSuperAdmin(session.role));
  if (refusFormateur) return { error: refusFormateur };
  // Retirer une règle générale de relecture peut laisser partir seul ce qu'elle retenait.
  const refusGarde = await refusReglageGarde(regle.template, regle.mode === "validation");
  if (refusGarde) return { error: refusGarde };
  const refusPdf = refusReglagePiecePdf(regle.template, regle.mode === "validation", session.role);
  if (refusPdf) return { error: refusPdf };

  await prisma.emailAutomationSetting.delete({ where: { id: parsed.data.id } });
  await logQualiopiActivity({
    action: "email.reglage.supprimer",
    targetType: "EmailAutomationSetting",
    targetId: parsed.data.id,
    changes: {},
    session,
  });

  revalidatePath("/[locale]/(admin)/[adminPrefix]/qualiopi/emails", "page");
  return { data: { id: parsed.data.id } };
}
