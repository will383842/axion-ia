/**
 * Réseau d'apporteurs — e-mails liés à l'ARGENT : un envoi qui ne part pas ne reste jamais muet.
 *
 * Avant : la facture de commission, le manquement, la suspension, l'avoir client, « non
 * commissionné », le régime de TVA et « virement fait » jetaient le résultat de `envoyer()`. Une
 * mise en file impossible (file en panne) ou une adresse bloquée (rebond dur, opposition) ne laissait
 * qu'un signal Sentry : l'apporteur n'apprenait rien et l'équipe non plus.
 *
 * Ici, quand le résultat est `indisponible` ou `retenu` :
 *   · l'équipe reçoit UNE alerte « à prévenir à la main » (une par clé d'envoi, jamais répétée) ;
 *   · si l'envoi est `rejouable` (la facture de commission) et que le problème est la mise en
 *     file, le message est gardé dans le journal d'activité (aucune migration) et renvoyé CHAQUE
 *     JOUR avec la même clé de journal et les mêmes pièces : jamais de seconde facture, jamais de
 *     second numéro (rien n'est recalculé, rien n'est régénéré).
 *
 * Jamais d'e-mail, de nom ni de montant dans l'alerte ou dans le journal : le nom est relu sur la
 * fiche au moment du renvoi. Ne lève jamais.
 */

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import { dejaEnvoye } from "./commissions";
import { envoyer, type EnvoiApporteur, type ResultatEnvoi } from "./envois";
import { signalerErreurReseau } from "./signaler";

export const ACTION_A_RENVOYER = "apporteur.email_argent_a_renvoyer";
export const ACTION_RENVOYE = "apporteur.email_argent_renvoye";

/** Au-delà, l'e-mail n'a plus de sens : l'alerte reste, le renvoi s'arrête. */
export const RENVOI_ARGENT_JOURS = 30;

export interface OptionsEnvoiArgent {
  /** Ce que l'équipe lit : « autofacture n° 2026-0042 », « avoir client »… Sans donnée personnelle. */
  libelle: string;
  maintenant?: Date;
  /** Garder le message pour le renvoyer chaque jour tant qu'il n'est pas parti. */
  rejouable?: {
    /** Le champ `contactName` est relu sur la fiche au renvoi (prénom + nom). */
    contactName: "prenom-nom";
  };
}

/** Une alerte équipe par clé d'envoi. */
async function alerter(
  e: Pick<EnvoiApporteur, "gabarit" | "entityType" | "entityId" | "jobId">,
  resultat: ResultatEnvoi,
  libelle: string,
  maintenant: Date,
  rejoue: boolean,
): Promise<void> {
  const motif =
    resultat === "retenu"
      ? "adresse bloquée (rebond ou opposition)"
      : "mise en file impossible (file d'e-mails en panne)";
  await alerteInterne({
    jobId: `alerte-envoi-non-parti-${e.jobId ?? `${e.gabarit}-${e.entityId}`}`.slice(0, 190),
    code: "apporteur_email_argent_non_parti",
    titre: "E-mail à l'apporteur non parti : à prévenir à la main",
    message: `${libelle} : l'e-mail n'est pas parti, ${motif}. ${
      rejoue
        ? "Il sera renvoyé automatiquement chaque jour ; si l'apporteur doit l'apprendre avant, prévenez-le à la main. Ne refaites rien d'autre : la pièce est déjà établie."
        : "Prévenez l'apporteur à la main (téléphone ou e-mail depuis la fiche) : rien ne sera renvoyé tout seul."
    }`,
    cibleType: "apporteur_reseau",
    cibleId: e.entityType === "ApporteurReseau" ? e.entityId : "inconnue",
    niveau: "important",
    chemin: e.entityType === "ApporteurReseau" ? `apporteurs/${e.entityId}` : "apporteurs",
    maintenant,
  });
}

/** Garde le message pour le renvoi quotidien. Rend vrai si la trace est écrite. */
async function garderPourRenvoi(
  e: EnvoiApporteur,
  rejouable: NonNullable<OptionsEnvoiArgent["rejouable"]>,
  maintenant: Date,
): Promise<boolean> {
  if (e.entityType !== "ApporteurReseau" || !e.jobId) return false;
  try {
    const { contactName: _nom, ...payload } = e.payload;
    await prisma.activityLog.create({
      data: {
        adminUserId: null,
        action: ACTION_A_RENVOYER,
        targetType: "apporteur_reseau",
        targetId: e.entityId,
        createdAt: maintenant,
        changes: {
          gabarit: e.gabarit,
          jobId: e.jobId,
          contactName: rejouable.contactName,
          payload,
          attachments: e.attachments ?? [],
        } as object,
      },
    });
    return true;
  } catch (err) {
    signalerErreurReseau("envoi argent : message non gardé pour le renvoi", err);
    return false;
  }
}

/**
 * `envoyer()` + filet. Rend le résultat de l'envoi, inchangé : l'appelant garde sa logique.
 */
export async function envoyerEmailArgent(
  e: EnvoiApporteur,
  o: OptionsEnvoiArgent,
): Promise<ResultatEnvoi> {
  const maintenant = o.maintenant ?? new Date();
  // `envoyer` ne lève jamais (il rend « indisponible ») : une exception inattendue remonte à l'appelant.
  const r: ResultatEnvoi = await envoyer(e);
  if (r !== "indisponible" && r !== "retenu") return r;
  try {
    const rejoue =
      r === "indisponible" && o.rejouable
        ? await garderPourRenvoi(e, o.rejouable, maintenant)
        : false;
    await alerter(e, r, o.libelle, maintenant, rejoue);
  } catch (err) {
    signalerErreurReseau("envoi argent : alerte équipe", err);
  }
  return r;
}

interface MessageGarde {
  gabarit: string;
  jobId: string;
  payload: Record<string, unknown>;
  attachments: NonNullable<EnvoiApporteur["attachments"]>;
}

function lireMessage(changes: unknown): MessageGarde | null {
  if (typeof changes !== "object" || changes === null) return null;
  const c = changes as Partial<MessageGarde>;
  if (typeof c.gabarit !== "string" || typeof c.jobId !== "string") return null;
  if (typeof c.payload !== "object" || c.payload === null) return null;
  return {
    gabarit: c.gabarit,
    jobId: c.jobId,
    payload: c.payload as Record<string, unknown>,
    attachments: Array.isArray(c.attachments) ? c.attachments : [],
  };
}

/**
 * Passage quotidien : renvoie les e-mails d'argent gardés dont l'envoi n'est jamais parti. Même clé
 * de journal, mêmes pièces, même texte : le renvoi ne crée rien. Rend le nombre d'e-mails partis.
 */
export async function renvoyerEmailsArgentManques(maintenant: Date): Promise<number> {
  const depuis = new Date(maintenant.getTime() - RENVOI_ARGENT_JOURS * 86_400_000);
  const [gardes, fermes] = await Promise.all([
    prisma.activityLog.findMany({
      where: { action: ACTION_A_RENVOYER, createdAt: { gte: depuis } },
      select: { targetId: true, changes: true },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
    prisma.activityLog.findMany({
      where: { action: ACTION_RENVOYE, createdAt: { gte: depuis } },
      select: { changes: true },
      take: 500,
    }),
  ]);
  const clos = new Set(
    fermes.map((f) => (f.changes as { jobId?: unknown } | null)?.jobId).filter(Boolean),
  );
  let partis = 0;
  for (const g of gardes) {
    const m = lireMessage(g.changes);
    if (!m || !g.targetId || clos.has(m.jobId)) continue;
    clos.add(m.jobId);
    try {
      const fermer = () =>
        prisma.activityLog.create({
          data: {
            adminUserId: null,
            action: ACTION_RENVOYE,
            targetType: "apporteur_reseau",
            targetId: g.targetId,
            createdAt: maintenant,
            changes: { jobId: m.jobId } as object,
          },
        });
      // Déjà parti entre-temps (renvoi à la main, autre passage) : on referme, rien n'est renvoyé.
      if (await dejaEnvoye(m.jobId)) {
        await fermer();
        continue;
      }
      const a = await prisma.apporteurReseau.findUnique({
        where: { id: g.targetId },
        select: { prenom: true, nom: true, email: true },
      });
      const destinataire = a ? (decryptPii(a.email) ?? "") : "";
      if (!a || !destinataire) continue;
      const r = await envoyer({
        gabarit: m.gabarit as EnvoiApporteur["gabarit"],
        destinataire,
        payload: {
          contactName: [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" "),
          ...m.payload,
        },
        entityType: "ApporteurReseau",
        entityId: g.targetId,
        jobId: m.jobId,
        attachments: m.attachments,
      });
      if (r === "envoye" || r === "en-validation") {
        await fermer();
        partis += 1;
      }
    } catch (err) {
      signalerErreurReseau("envoi argent : renvoi quotidien", err);
    }
  }
  return partis;
}

/**
 * Pour un envoi déjà fait ailleurs (ex. `envoyerConfirmationVirement`, qui vit dans `envois.ts`) :
 * même alerte « à prévenir à la main » si le résultat est `indisponible` ou `retenu`. Ne lève jamais.
 */
export async function signalerSiNonParti(
  resultat: ResultatEnvoi,
  e: Pick<EnvoiApporteur, "gabarit" | "entityType" | "entityId" | "jobId">,
  libelle: string,
  maintenant: Date = new Date(),
): Promise<void> {
  if (resultat !== "indisponible" && resultat !== "retenu") return;
  try {
    await alerter(e, resultat, libelle, maintenant, false);
  } catch (err) {
    signalerErreurReseau("envoi argent : alerte équipe", err);
  }
}
