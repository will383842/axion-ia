/**
 * Dépôt — approbation d'un job déposé, EXACTEMENT comme le bouton « Approuver / Publier » de la
 * console (`approveReview`) : la fiche `ReviewQueue` passe `pending → approved`, `reviewedBy` est
 * posé, le job de publication est mis en file (tier-1 indexable), l'action est journalisée.
 *
 * Aucune garde n'est contournée : le worker de publication rejoue TOUT à la sortie de la file
 * (doctrine, fenêtre horaire, plafond du jour, porte qualité et sa dérogation humaine, preuve de
 * vérification des faits). Ce module ne publie rien lui-même. Essai à blanc par défaut.
 *
 * PUR (ports injectés) : l'accès base et Redis est dans `approbation-io.ts`.
 */

import { factCheckClaudePasse } from "../fact-check/fact-check-claude-drapeau";
import {
  demanderDerogation,
  resumeDerogation,
  type DerogationReserves,
} from "../fact-check/derogation-reserves";
import { refusDePublication } from "../publication/adresse-finale";
import { messageSousSeuil } from "../quality/reglages-boucle-defauts";
import { cleIdempotencePlan365 } from "../plan-365/plan-365";
import type { SujetPlan365 } from "../plan-365/types";
import { CREATEUR_DEPOT, trouverSujet } from "./depot";

/** Mêmes rôles que `requireAdmin()` de la console. */
export const ROLES_VALIDATEUR: ReadonlyArray<string> = ["super_admin", "admin", "editor"];

export interface JobAApprouver {
  readonly id: string;
  readonly status: string;
  readonly createdBy: string | null;
  readonly contentType: string;
  /** Entrée du job : son mot-clé donne l'adresse publiée. */
  readonly inputPayload?: unknown;
  readonly sortie: Record<string, unknown> | null;
  readonly articleExiste: boolean;
  /** Note qualité du job ; `null` = inconnue (pas de refus, comme `approveReview`). */
  readonly qualityScore: number | null;
  readonly review: { readonly id: string; readonly status: string } | null;
}

export interface Validateur {
  readonly id: string;
  readonly email: string;
  readonly role: string;
  readonly actif: boolean;
}

export interface PortsApprobation {
  readonly chargerJob: (cle: string) => Promise<JobAApprouver | null>;
  /** Cherche un administrateur par e-mail ou identifiant. */
  readonly trouverValidateur: (reference: string) => Promise<Validateur | null>;
  /** Seuil minimum de la boucle qualité (réglage illisible → défaut 75), comme `lireSeuilBoucle`. */
  readonly seuilBoucle: () => Promise<number>;
  /** La file de publication est joignable (Redis configuré). Sans elle, on n'approuve pas. */
  readonly fileDisponible: () => boolean;
  /** AUD-L7b : refus qui cite le fait démenti (`refusFaitDementi`), ou `null`. */
  readonly faitDementi: (reviewId: string) => Promise<string | null>;
  /** `pending → approved` atomique (`updateMany` sur le statut) ; `false` si déjà transitionnée. */
  /**
   * `options` seulement pour « publier malgré les réserves » : le marqueur et la note de la fiche,
   * écrits avec l'approbation (même transaction côté ports réels, qui relisent la sortie fraîche du job
   * et refusent si les réserves ont changé depuis l'analyse).
   */
  readonly approuver: (
    reviewId: string,
    validateurId: string,
    options?: {
      readonly jobId: string;
      readonly derogation: DerogationReserves;
      readonly notes: string;
    },
  ) => Promise<boolean>;
  readonly enfiler: (reviewId: string) => Promise<"enfile" | "deja_en_vol">;
  readonly journaliser: (args: {
    readonly reviewId: string;
    readonly validateurId: string;
    readonly jobId: string;
    readonly cle: string;
    readonly derogation?: DerogationReserves;
  }) => Promise<void>;
}

export type IssueApprobation = "approuve" | "essai" | "refuse";

export interface RapportApprobation {
  readonly issue: IssueApprobation;
  readonly id: string;
  readonly cle: string;
  readonly motifs: string[];
  readonly avertissements: string[];
  readonly validateur?: string;
  readonly enfile?: "enfile" | "deja_en_vol";
}

export async function approuverJobDepose(
  ports: PortsApprobation,
  plan: ReadonlyArray<SujetPlan365>,
  entree: {
    readonly id: string;
    readonly par: string;
    readonly ecrire: boolean;
    /** `--malgre-reserves --motif` : super_admin seulement, vérification « avec réserve » seulement. */
    readonly malgreReserves?: { readonly motif: string };
  },
): Promise<RapportApprobation> {
  const sujet = trouverSujet(plan, entree.id);
  const refus = (id: string, cle: string, motifs: string[]): RapportApprobation => ({
    issue: "refuse",
    id,
    cle,
    motifs,
    avertissements: [],
  });
  if (!sujet) return refus(entree.id, "", [`sujet inconnu du plan 365 : « ${entree.id} »`]);
  const cle = cleIdempotencePlan365(sujet.id);
  if (!entree.par.trim()) return refus(sujet.id, cle, ["validateur à nommer : --par <e-mail>"]);

  const job = await ports.chargerJob(cle);
  if (!job) return refus(sujet.id, cle, [`aucun job déposé pour la clé ${cle}`]);
  if (job.createdBy !== CREATEUR_DEPOT) {
    return refus(sujet.id, cle, [`le job ${job.id} n'est pas un dépôt manuel`]);
  }
  if (job.articleExiste) {
    return refus(sujet.id, cle, [`le job ${job.id} est déjà publié`]);
  }
  if (!job.review) return refus(sujet.id, cle, [`le job ${job.id} n'a pas de fiche de relecture`]);
  if (job.review.status !== "pending") {
    return refus(sujet.id, cle, [
      `la fiche de relecture est « ${job.review.status} » : seule une fiche « pending » s'approuve (comme le bouton)`,
    ]);
  }

  // Même refus que `approveReview` : jamais d'approbation ordinaire sous le seuil de la boucle.
  if (typeof job.qualityScore === "number") {
    const seuil = await ports.seuilBoucle();
    if (job.qualityScore < seuil) {
      return refus(sujet.id, cle, [messageSousSeuil(job.qualityScore, seuil)]);
    }
  }

  const v = await ports.trouverValidateur(entree.par.trim());
  if (!v) return refus(sujet.id, cle, [`validateur introuvable : « ${entree.par} »`]);
  if (!v.actif) return refus(sujet.id, cle, [`le compte de ${v.email} n'est pas actif`]);
  if (entree.malgreReserves && v.role !== "super_admin") {
    return refus(sujet.id, cle, [
      `${v.email} (rôle ${v.role}) ne peut pas publier malgré les réserves : super_admin requis`,
    ]);
  }
  if (!ROLES_VALIDATEUR.includes(v.role)) {
    return refus(sujet.id, cle, [
      `${v.email} (rôle ${v.role}) ne peut pas approuver : ${ROLES_VALIDATEUR.join(", ")} requis`,
    ]);
  }
  if (!ports.fileDisponible()) {
    return refus(sujet.id, cle, [
      "file de publication injoignable (REDIS_URL absent) : rien n'est approuvé, une fiche approuvée sans job resterait en attente",
    ]);
  }

  // AUD-L7b : comme à la console, un fait démenti ferme l'approbation, « malgré les réserves » compris.
  const dementi = await ports.faitDementi(job.review.id);
  if (dementi) return refus(sujet.id, cle, [dementi]);
  // Prix de la maison, financement, certification, texte caché : refus dès l'approbation.
  const interdit = refusDePublication({
    ...job,
    inputPayload: job.inputPayload,
    outputJsonRaw: job.sortie,
  });
  if (interdit) return refus(sujet.id, cle, [interdit]);

  // « Malgré les réserves » : mêmes règles que le bouton de la console (module partagé).
  let derogation: DerogationReserves | null = null;
  if (entree.malgreReserves) {
    const d = demanderDerogation({
      sortie: job.sortie,
      role: v.role,
      userId: v.id,
      email: v.email,
      motif: entree.malgreReserves.motif,
      maintenant: new Date(),
    });
    if (!d.ok) return refus(sujet.id, cle, [d.raison]);
    derogation = d.derogation;
  }

  // Information, jamais un contournement : le worker tranche seul à la publication.
  const avertissements: string[] = [];
  if (derogation) {
    avertissements.push(
      `publication malgré ${derogation.nonVerifiees} affirmation(s) non vérifiée(s), sous la responsabilité de ${v.email} : le worker rejoue toutes les autres gardes`,
    );
  } else if (!factCheckClaudePasse(job.sortie)) {
    avertissements.push(
      "aucune preuve de vérification des faits sur ce job : la porte qualité retiendra l'article (relancer avec deposer.ts --id … --verifier AVANT d'approuver)",
    );
  }

  if (!entree.ecrire) {
    return {
      issue: "essai",
      id: sujet.id,
      cle,
      motifs: [],
      avertissements,
      validateur: v.email,
    };
  }
  const ok = derogation
    ? await ports.approuver(job.review.id, v.id, {
        jobId: job.id,
        derogation,
        notes: resumeDerogation(derogation).slice(0, 1000),
      })
    : await ports.approuver(job.review.id, v.id);
  if (!ok) {
    return refus(sujet.id, cle, ["la fiche a changé d'état entre-temps : rien n'est fait"]);
  }
  const enfile = await ports.enfiler(job.review.id);
  await ports.journaliser({
    reviewId: job.review.id,
    validateurId: v.id,
    jobId: job.id,
    cle,
    ...(derogation ? { derogation } : {}),
  });
  return {
    issue: "approuve",
    id: sujet.id,
    cle,
    motifs: [],
    avertissements,
    validateur: v.email,
    enfile,
  };
}

export function formaterRapportApprobation(r: RapportApprobation): string {
  const titre =
    r.issue === "approuve"
      ? "APPROUVÉ — publication mise en file (le worker rejoue toutes les gardes)"
      : r.issue === "essai"
        ? "ESSAI À BLANC — rien n'est écrit (ajouter --ecrire)"
        : "APPROBATION REFUSÉE — rien n'est écrit";
  const l = [titre, `sujet ${r.id}${r.cle ? ` · clé ${r.cle}` : ""}`];
  if (r.validateur) l.push(`validateur : ${r.validateur}`);
  if (r.enfile === "deja_en_vol")
    l.push("· un job de publication est déjà en vol pour cette fiche");
  for (const a of r.avertissements) l.push(`⚠ ${a}`);
  for (const m of r.motifs) l.push(`✗ ${m}`);
  return l.join("\n");
}

const UUID_JOURNAL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ce que l'approbation écrit dans `ActivityLog`. Les colonnes `admin_user_id` et `target_id`
 * sont des `@db.Uuid` : `ReviewQueue.id` est un cuid, donc l'ancien `targetId: reviewId`
 * faisait lever l'écriture (avalée par le best-effort : aucune trace). La fiche et le validateur
 * restent lisibles dans `changes` ; une colonne UUID ne reçoit jamais autre chose qu'un UUID.
 */
export function entreeJournalApprobation(a: {
  readonly reviewId: string;
  readonly validateurId: string;
  readonly jobId: string;
  readonly cle: string;
  readonly derogation?: DerogationReserves;
}) {
  return {
    acteur: {
      adminUserId: UUID_JOURNAL.test(a.validateurId) ? a.validateurId : null,
      ipAddress: null,
      userAgent: null,
    },
    entree: {
      action: a.derogation
        ? "content-gen.review.approve-malgre-reserves"
        : "content-gen.review.approve",
      targetType: "ReviewQueue",
      targetId: UUID_JOURNAL.test(a.reviewId) ? a.reviewId : null,
      changes: {
        transition: "pending→approved",
        origine: "cli-depot-approuver",
        reviewId: a.reviewId,
        validateurId: a.validateurId,
        jobId: a.jobId,
        cle: a.cle,
        ...(a.derogation
          ? {
              motif: a.derogation.motif,
              phrasesNonVerifiees: a.derogation.phrases,
              nonVerifiees: a.derogation.nonVerifiees,
              derogationLe: a.derogation.le,
              derogationPar: a.derogation.par,
            }
          : {}),
      },
    },
  };
}
