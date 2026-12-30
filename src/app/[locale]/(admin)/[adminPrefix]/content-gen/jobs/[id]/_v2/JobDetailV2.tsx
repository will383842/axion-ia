// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Job detail V2 — utilise AdminPageShell + AdminPageHeader + AdminCard.
// IMPORTANT : JobLogStream préservé intégralement (contrat SSE inchangé).
// Server Actions retry/cancel inline préservées.
// SP-04 P1 — liens contextuels template parent + review-queue associée.

import Link from "next/link";
import { cleFiche, lienFiche } from "@/features/console-contenus/liens";
import {
  AdminPageShell,
  AdminPageHeader,
  AdminCard,
  AdminEtatBooleen,
} from "@/components/admin/ui";
import { MESSAGE_DEJA_LANCEE } from "@/server/content-gen/queue/lancement-manuel-messages";
import { estReportAffiche, motifAffichable } from "@/server/content-gen/queue/motif-affichable";
import { PanneauEquipe } from "./PanneauEquipe";
import { PanneauVerificationWeb } from "./PanneauVerificationWeb";
import { JobLogStream } from "@/components/admin/content-gen/JobLogStream";
import { JobsLiveStream } from "@/components/admin/content-gen/JobsLiveStream";
import { cancelJob, retryJob } from "@/server/actions/content-gen/jobs";
import { accorderRallongeBudget } from "@/server/actions/content-gen/jobs-rallonge";
import {
  estAttenteBudget,
  peutContinuerArticle,
  relanceAbandonnee,
  totalAutoriseUsd,
} from "@/server/content-gen/queue/budget-article";
import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { estJobEssaiClaude } from "@/server/content-gen/essai-claude";
import { estJobPorteur } from "@/server/content-gen/providers/job-porteur";
import { PREFIXE_CLE_PLAN_365 } from "@/server/content-gen/plan-365/plan-365";
import { formatDateFr } from "@/lib/format-date-fr";
import { libelleInstructionIA } from "@/components/admin/content-gen/template-labels";
import {
  contentTypeLabelFr,
  jobStatusLabelFr,
  searchIntentLabelFr,
} from "@/server/content-gen/shared/admin-labels";
import { montantUsd } from "@/lib/montant-usd";

// Heure seule (Europe/Paris) avec secondes — la table des logs horodate des
// étapes d'un même job, la date complète serait répétée sur chaque ligne.
const HEURE_LOG_FR = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

interface JobLog {
  id: string;
  timestamp: Date;
  level: string;
  step: string;
  message: string;
}

interface JobData {
  id: string;
  contentType: string;
  status: string;
  priority: number;
  retryCount: number;
  startedAt: Date | null;
  completedAt: Date | null;
  durationMs: number | null;
  anchorVilleSlug: string | null;
  anchorDepartementCode: string | null;
  anchorRegionSlug: string | null;
  targetAudienceSize: string | null;
  targetAudienceOrganisation: string | null;
  targetSearchIntent: string;
  qualityScore: number | null;
  seoScore: number | null;
  plagiarismScore: unknown;
  readabilityScore: unknown;
  doctrineCheckPassed: boolean | null;
  tokensInput: number | null;
  tokensOutput: number | null;
  costUsd: unknown;
  errorMessage: string | null;
  /** Clé et charge du job : servent à masquer « Rejouer » comme le fait le serveur. */
  idempotencyKey?: string | null;
  inputPayload?: unknown;
  /** Sortie persistée : `equipe` (journal de l'équipe) et `verificationWeb` sont lus ici. */
  outputJsonRaw?: unknown;
  createdAt: Date;
  updatedAt?: Date | null;
  logs: ReadonlyArray<JobLog>;
  // Liens contextuels SP-04 P1
  templateId?: string | null;
  campaignId?: string | null;
  template?: { id: string; slug: string; name: string; version: number } | null;
  reviewQueue?: { id: string; status: string } | null;
}

interface Props {
  job: JobData;
  adminPrefix?: string;
  /** Arrivé par `?deja=1` : le clic a retrouvé un job déjà lancé, rien de neuf n'est parti. */
  dejaLancee?: boolean;
  /** Dépense de l'article lue au registre ; absente = illisible, seul le total est annoncé. */
  depenseUsd?: number | undefined;
}

/** « 6 h 02 min », « 21 s » — pour l'écart création → fin d'un job. */
function formatDureeHumaine(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${String(m % 60).padStart(2, "0")} min`;
}

/** Clé et charge du job, dans la forme attendue par les fonctions du serveur. */
function marques(job: JobData): { idempotencyKey: string | null; inputPayload: unknown } {
  return { idempotencyKey: job.idempotencyKey ?? null, inputPayload: job.inputPayload };
}

function phraseSansRejeu(job: JobData): string {
  if ((job.idempotencyKey ?? "").startsWith(PREFIXE_CLE_PLAN_365)) {
    // Un sujet réussi ou en cours ne « se relance » pas : la phrase n'a de sens qu'après un échec.
    return job.status === "failed" || job.status === "cancelled"
      ? "Ce sujet se relance depuis l'écran Plan 365."
      : "";
  }
  if (estJobPorteur(marques(job))) {
    return "Cette ligne sert seulement à réserver la dépense : elle ne se relance pas.";
  }
  return "Ce brouillon d'essai ne se relance jamais : il pourrait être publié par erreur.";
}

/** Libellé et confirmation du bouton de rallonge : toujours le vrai maximum. */
function textesRallonge(job: JobData, depenseUsd: number | undefined) {
  const reprise = relanceAbandonnee(job);
  const total = totalAutoriseUsd(job.inputPayload, reprise);
  const verbe = reprise ? "Reprendre la relance" : "Continuer cet article";
  const question = reprise
    ? "Reprendre la relance de cet article, sans rallonge de plus ?"
    : "Continuer cet article ?";
  const autorise = `Total autorisé pour cet article : ${montantUsd(total)}`;
  if (depenseUsd === undefined) {
    return {
      libelle: `${verbe} (total autorisé : ${montantUsd(total)})`,
      confirmation: `${question} ${autorise}, dépense déjà faite comprise.`,
    };
  }
  const reste = montantUsd(Math.max(0, total - depenseUsd));
  return {
    libelle: `${verbe} (jusqu'à ${reste} de plus)`,
    confirmation: `${question} ${autorise}, dont ${montantUsd(depenseUsd)} déjà dépensés. Jusqu'à ${reste} de plus pourront être dépensés.`,
  };
}

export function JobDetailV2({
  job,
  adminPrefix,
  dejaLancee = false,
  depenseUsd,
}: Props): React.ReactElement {
  const motif = motifAffichable(job.errorMessage, job.status);
  async function retry(_etat: ResultatAction | null): Promise<ResultatAction> {
    "use server";
    return retryJob(job.id);
  }

  async function cancel(_etat: ResultatAction | null): Promise<ResultatAction> {
    "use server";
    return cancelJob(job.id);
  }

  async function continuer(_etat: ResultatAction | null): Promise<ResultatAction> {
    "use server";
    return accorderRallongeBudget(job.id);
  }

  const enAttenteBudget =
    job.status === "needs_review" && (estAttenteBudget(job.errorMessage) || relanceAbandonnee(job));
  const rallonge = peutContinuerArticle(job) ? textesRallonge(job, depenseUsd) : null;

  const isRunning =
    job.status === "running" ||
    job.status === "queued" ||
    job.status === "generating_text" ||
    job.status === "generating_image" ||
    job.status === "quality_improving";
  // Même règle que `cancelJob` : tout sauf publié ou annulé ; un échec relançable se laisse arrêter.
  const peutAnnuler = isRunning || job.status === "failed" || enAttenteBudget;

  // Fix 2026-08-15 (audit e2e, E8) — les jobs en quarantaine n'avaient AUCUNE
  // issue : le bouton « Rejouer » n'apparaissait que pour failed/cancelled, la
  // seule action restante était la suppression définitive (contenu perdu à vie,
  // slot de campagne consommé). Aligné sur les statuts que le serveur accepte
  // (`RETRYABLE_JOB_STATUSES` de jobs.ts). Les `landing_ville` restent exclus :
  // CLI-only, le serveur refuse leur rejeu (E1) — on ne montre pas un bouton
  // qui mènerait à coup sûr à une erreur.
  // Lot E2 — mêmes fonctions que le serveur, qui garde ses refus : plan 365, porteur, essai.
  const estPlan365 = (job.idempotencyKey ?? "").startsWith(PREFIXE_CLE_PLAN_365);
  const jobSansRejeu = estPlan365 || estJobPorteur(marques(job)) || estJobEssaiClaude(marques(job));
  const isRetryable =
    !jobSansRejeu &&
    (job.status === "failed" ||
      job.status === "cancelled" ||
      job.status === "quarantined_critical" ||
      job.status === "quarantined_factcheck") &&
    job.contentType !== "landing_ville";

  return (
    <AdminPageShell width="wide">
      {dejaLancee ? (
        <p role="status" className="admin-meta-block">
          {MESSAGE_DEJA_LANCEE}
        </p>
      ) : null}
      <AdminPageHeader
        title={`Job ${job.id.slice(0, 12)}…`}
        description={`${contentTypeLabelFr(job.contentType)} · ${jobStatusLabelFr(job.status)} · créé ${formatDateFr(job.createdAt)}`}
        actions={
          <div className="flex flex-wrap gap-[var(--space-admin-3)]">
            {rallonge ? (
              <FormulaireAvecRefus action={continuer}>
                <ConfirmSubmitButton
                  className="admin-button admin-bouton-multiligne"
                  confirmMessage={rallonge.confirmation}
                >
                  {rallonge.libelle}
                </ConfirmSubmitButton>
              </FormulaireAvecRefus>
            ) : null}
            {isRetryable ? (
              <FormulaireAvecRefus action={retry}>
                <ConfirmSubmitButton
                  className="admin-button"
                  confirmMessage="Relancer cette génération ? Le brouillon actuel sera remplacé et une nouvelle dépense aura lieu."
                >
                  Rejouer
                </ConfirmSubmitButton>
              </FormulaireAvecRefus>
            ) : null}
            {jobSansRejeu && phraseSansRejeu(job) ? (
              <p className="admin-meta-block">{phraseSansRejeu(job)}</p>
            ) : null}
            {peutAnnuler ? (
              <FormulaireAvecRefus action={cancel}>
                <ConfirmSubmitButton
                  className="admin-button-ghost"
                  confirmMessage="Annuler cette génération ?"
                >
                  Annuler
                </ConfirmSubmitButton>
              </FormulaireAvecRefus>
            ) : null}
          </div>
        }
      />

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Chronologie</h2>
        <ul className="admin-inline-list">
          <li>
            <strong>Statut :</strong> {jobStatusLabelFr(job.status)}
          </li>
          <li>
            <strong>Priorité :</strong> {job.priority}
          </li>
          <li>
            <strong>Tentatives :</strong> {job.retryCount}
          </li>
          <li>
            <strong>Démarré :</strong> {formatDateFr(job.startedAt)}
          </li>
          <li>
            <strong>Terminé :</strong> {formatDateFr(job.completedAt)}
          </li>
          <li>
            {/* `durationMs` ne mesure que l'appel de génération ; `completedAt`
                est réécrit à la publication (drip-window 08:00) : 21 s de
                génération pour 6 h d'attente, les deux sont vrais. */}
            <strong>Durée de génération (IA) :</strong>{" "}
            {job.durationMs ? `${(job.durationMs / 1000).toFixed(1)} s` : "—"}
          </li>
          <li>
            <strong>Temps total (création → fin) :</strong>{" "}
            {job.startedAt && job.completedAt
              ? formatDureeHumaine(job.completedAt.getTime() - job.startedAt.getTime())
              : "—"}
          </li>
        </ul>
      </AdminCard>

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Géo + audience</h2>
        <ul className="admin-inline-list">
          <li>Ville : {job.anchorVilleSlug ?? "—"}</li>
          <li>Dépt : {job.anchorDepartementCode ?? "—"}</li>
          <li>Région : {job.anchorRegionSlug ?? "—"}</li>
          <li>Taille : {job.targetAudienceSize ?? "—"}</li>
          <li>Organisation : {job.targetAudienceOrganisation ?? "—"}</li>
          <li>Intention : {searchIntentLabelFr(job.targetSearchIntent)}</li>
        </ul>
      </AdminCard>

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Métriques</h2>
        <ul className="admin-inline-list">
          <li>
            <strong>Qualité :</strong> {job.qualityScore ?? "—"}
          </li>
          <li>
            <strong>SEO :</strong> {job.seoScore ?? "—"}
          </li>
          <li>
            <strong>Plagiat :</strong>{" "}
            {job.plagiarismScore ? Number(job.plagiarismScore).toFixed(2) : "—"}
          </li>
          <li>
            <strong>Lisibilité :</strong>{" "}
            {job.readabilityScore ? Number(job.readabilityScore).toFixed(2) : "—"}
          </li>
          <li>
            <strong>Doctrine OK :</strong>{" "}
            {job.doctrineCheckPassed === null ? (
              "—"
            ) : (
              <AdminEtatBooleen
                actif={job.doctrineCheckPassed}
                libelles={{ vrai: "Contrôle doctrine réussi", faux: "Contrôle doctrine échoué" }}
              />
            )}
          </li>
          <li>
            {/* Le worker écrit `tokensInput: 0` (détail dans CostLedger) : 0 n'est
                pas une mesure, ne pas l'afficher comme telle. */}
            <strong>Jetons :</strong>{" "}
            {job.tokensInput
              ? `${job.tokensInput} en entrée, `
              : "entrée non mesurée (voir Coûts), "}
            {job.tokensOutput ?? 0} en sortie
          </li>
          <li>
            <strong>Coût :</strong> {job.costUsd ? montantUsd(Number(job.costUsd), 4) : "—"}
          </li>
        </ul>
      </AdminCard>

      {/* Liens contextuels P1 */}
      {adminPrefix && (job.template || job.reviewQueue || job.campaignId) ? (
        <AdminCard className="mb-[var(--space-admin-5)]">
          <h2 className="admin-h2">Liens contextuels</h2>
          <ul className="admin-inline-list">
            {job.template ? (
              <li>
                <strong>Instruction IA :</strong>{" "}
                <Link
                  href={`/fr/${adminPrefix}/content-gen/templates/${job.template.id}`}
                  className="admin-link"
                >
                  {libelleInstructionIA(job.template.slug, job.template.name)} (v
                  {job.template.version})
                </Link>
              </li>
            ) : null}
            {job.campaignId ? (
              <li>
                <strong>Campagne :</strong>{" "}
                <Link
                  href={`/fr/${adminPrefix}/content-gen/coverage/${encodeURIComponent(job.campaignId)}`}
                  className="admin-link"
                >
                  {job.campaignId.slice(0, 12)}…
                </Link>
              </li>
            ) : null}
            {job.reviewQueue ? (
              <li>
                <strong>Revue :</strong>{" "}
                {job.reviewQueue.status === "pending" ? (
                  <>
                    <Link
                      href={lienFiche(adminPrefix, cleFiche("j", job.id))}
                      className="admin-link"
                    >
                      Relire (rendu du site)
                    </Link>
                    {" · "}
                  </>
                ) : null}
                <Link
                  href={`/fr/${adminPrefix}/content-gen/review-queue/${encodeURIComponent(job.reviewQueue.id)}`}
                  className="admin-link"
                >
                  Revue #{job.reviewQueue.id.slice(0, 8)}… · {job.reviewQueue.status}
                </Link>
              </li>
            ) : null}
          </ul>
        </AdminCard>
      ) : null}

      {motif ? (
        <AdminCard className="mb-[var(--space-admin-5)] border-l-4 border-l-[color:var(--color-admin-destructive)]">
          <h2 className="admin-h2">
            {enAttenteBudget
              ? "En attente de budget"
              : estReportAffiche(job.errorMessage)
                ? "En attente"
                : "Erreur"}
          </h2>
          <pre className="text-[length:var(--text-admin-sm)] whitespace-pre-wrap">{motif}</pre>
        </AdminCard>
      ) : null}

      <PanneauEquipe outputJsonRaw={job.outputJsonRaw} />
      <PanneauVerificationWeb outputJsonRaw={job.outputJsonRaw} />

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Progression temps réel</h2>
        {/* Sprint A-suite P6 — Item 5. JobsLiveStream : statut + progress bar + qualityScore SSE. */}
        <JobsLiveStream jobId={job.id} initialStatus={job.status} />
      </AdminCard>

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Flux en direct (journaux)</h2>
        <JobLogStream jobId={job.id} />
      </AdminCard>

      <AdminCard variant="compact">
        <h2 className="admin-h2">Logs persistés ({job.logs.length})</h2>
        {job.logs.length === 0 ? (
          <p className="admin-meta-block">Aucun log persisté.</p>
        ) : (
          <div
            className="admin-table-wrapper"
            tabIndex={0}
            role="region"
            aria-label="Logs persistés du job"
          >
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Horodatage</th>
                  <th>Niveau</th>
                  <th>Étape</th>
                  <th>Message</th>
                </tr>
              </thead>
              <tbody>
                {job.logs.map((l) => (
                  <tr key={l.id}>
                    <td>{HEURE_LOG_FR.format(l.timestamp)}</td>
                    <td>{l.level}</td>
                    <td>
                      <code>{l.step}</code>
                    </td>
                    <td title={l.message}>{l.message.slice(0, 120)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
