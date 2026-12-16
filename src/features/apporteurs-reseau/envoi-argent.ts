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
 * Jamais d'e-mail ni de nom dans l'alerte ou dans le journal : le nom est relu sur la fiche au
 * moment du renvoi. ⚠️ Le journal garde pourtant la charge du message (`changes.payload` : montant,
 * somme du virement, échéance, avoirs, numéro de pièce) : c'est ce qui permet de renvoyer le même
 * texte sans rien recalculer. L'alerte, elle, ne porte aucun montant.
 *
 * L'alerte ne dépend PAS de la file d'e-mails (c'est elle qui peut être en panne) : elle est
 * aussi écrite dans la console par Postgres (`AlerteSysteme`). Au-delà de 30 jours sans envoi,
 * le renvoi s'arrête et une dernière alerte dit « à faire à la main ».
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
/** On relit un peu plus loin que le renvoi, pour signaler UNE fois l'abandon d'un renvoi. */
const RELECTURE_ARGENT_JOURS = 90;
const PAGE = 100;
const PAGES_MAX = 20;

export interface OptionsEnvoiArgent {
  /** Ce que l'équipe lit : « autofacture n° 2026-0042 », « avoir client »… Sans donnée personnelle. */
  libelle: string;
  maintenant?: Date;
  /** L'apporteur concerné : cible de l'alerte quand l'entité de l'envoi n'est pas l'apporteur. */
  apporteurId?: string;
  /** Garder le message pour le renvoyer chaque jour tant qu'il n'est pas parti. */
  rejouable?: {
    /** Le champ `contactName` est relu sur la fiche au renvoi (prénom + nom). */
    contactName: "prenom-nom";
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Une alerte équipe : par e-mail (clé unique) ET dans la console par Postgres. Quand la file
 * d'e-mails est en panne, la seconde est la seule qui tienne. Ne lève jamais.
 */
async function alerteEquipe(a: {
  jobId: string;
  code: string;
  titre: string;
  message: string;
  apporteurId: string | null;
  maintenant: Date;
}): Promise<void> {
  const emailParti = await alerteInterne({
    jobId: a.jobId.slice(0, 190),
    code: a.code,
    titre: a.titre,
    message: a.message,
    cibleType: "apporteur_reseau",
    cibleId: a.apporteurId ?? "inconnue",
    niveau: "important",
    chemin: a.apporteurId ? `apporteurs/${a.apporteurId}` : "apporteurs",
    maintenant: a.maintenant,
  });
  try {
    const { creerOuDedup } = await import("@/server/qualiopi/alertes/alertes-service");
    await creerOuDedup({
      code: a.code,
      niveau: "important",
      titre: a.titre,
      message: `${a.message} (clé d'envoi : ${a.jobId.slice(0, 190)})`,
      cibleType: "ApporteurEmailArgent",
      // `cible_id` est un UUID : l'apporteur, ou rien. La clé d'envoi va dans `metadata` et le
      // message (stable par clé : une alerte résolue n'est pas recréée).
      ...(a.apporteurId && UUID.test(a.apporteurId) ? { cibleId: a.apporteurId } : {}),
      metadata: { apporteurId: a.apporteurId, cleEnvoi: a.jobId.slice(0, 190) },
    });
  } catch (err) {
    signalerErreurReseau("envoi argent : alerte console", err);
  }
  if (!emailParti) {
    signalerErreurReseau(
      "envoi argent : alerte équipe non partie par e-mail (la console la porte)",
      new Error(a.code),
    );
  }
}

/** Une alerte équipe par clé d'envoi. */
async function alerter(
  e: Pick<EnvoiApporteur, "gabarit" | "entityType" | "entityId" | "jobId">,
  resultat: ResultatEnvoi,
  libelle: string,
  maintenant: Date,
  rejoue: boolean,
  apporteurId?: string,
): Promise<void> {
  const motif =
    resultat === "retenu"
      ? "adresse bloquée (rebond ou opposition)"
      : "mise en file impossible (file d'e-mails en panne)";
  await alerteEquipe({
    jobId: `alerte-envoi-non-parti-${e.jobId ?? `${e.gabarit}-${e.entityId}`}`,
    code: "apporteur_email_argent_non_parti",
    titre: "E-mail à l'apporteur non parti : à prévenir à la main",
    message: `${libelle} : l'e-mail n'est pas parti, ${motif}. ${
      rejoue
        ? "Il sera renvoyé automatiquement chaque jour pendant 30 jours ; si l'apporteur doit l'apprendre avant, prévenez-le à la main. Ne refaites rien d'autre : la pièce est déjà établie."
        : "Prévenez l'apporteur à la main (téléphone ou e-mail depuis la fiche) : rien ne sera renvoyé tout seul."
    }`,
    apporteurId: e.entityType === "ApporteurReseau" ? e.entityId : (apporteurId ?? null),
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
    await alerter(e, r, o.libelle, maintenant, rejoue, o.apporteurId);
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

/** Relit TOUTES les lignes d'une action (par pages) : les closes ne doivent pas masquer les suivantes. */
async function lireTout<T>(lire: (skip: number) => Promise<T[]>): Promise<T[]> {
  const tout: T[] = [];
  for (let page = 0; page < PAGES_MAX; page += 1) {
    const lot = await lire(page * PAGE);
    tout.push(...lot);
    if (lot.length < PAGE) break;
  }
  return tout;
}

/**
 * Passage quotidien : renvoie les e-mails d'argent gardés dont l'envoi n'est jamais parti. Même clé
 * de journal, mêmes pièces, même texte : le renvoi ne crée rien. Rend le nombre d'e-mails partis.
 */
export async function renvoyerEmailsArgentManques(maintenant: Date): Promise<number> {
  const jour = 86_400_000;
  const depuis = new Date(maintenant.getTime() - RENVOI_ARGENT_JOURS * jour);
  const depuisLoin = new Date(maintenant.getTime() - RELECTURE_ARGENT_JOURS * jour);
  const [gardes, fermes] = await Promise.all([
    lireTout((skip) =>
      prisma.activityLog.findMany({
        where: { action: ACTION_A_RENVOYER, createdAt: { gte: depuisLoin } },
        select: { targetId: true, changes: true, createdAt: true },
        orderBy: { createdAt: "asc" },
        skip,
        take: PAGE,
      }),
    ),
    lireTout((skip) =>
      prisma.activityLog.findMany({
        where: { action: ACTION_RENVOYE, createdAt: { gte: depuisLoin } },
        select: { changes: true },
        orderBy: { createdAt: "asc" },
        skip,
        take: PAGE,
      }),
    ),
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
      // Hors fenêtre : le renvoi s'arrête, et l'équipe le sait (une seule alerte par clé).
      if (g.createdAt && g.createdAt < depuis) {
        await alerteEquipe({
          jobId: `alerte-renvoi-abandonne-${m.jobId}`,
          code: "apporteur_email_argent_renvoi_abandonne",
          titre: "E-mail à l'apporteur : renvoi abandonné, à faire à la main",
          message: `Un e-mail d'argent (${m.gabarit}) n'est jamais parti en ${RENVOI_ARGENT_JOURS} jours : le renvoi automatique est abandonné. Prévenez l'apporteur à la main depuis sa fiche ; la pièce est déjà établie, ne refaites rien d'autre.`,
          apporteurId: g.targetId,
          maintenant,
        });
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
