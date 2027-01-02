// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
// P0-2 Sprint P5 — QualityIterationsBadge + qualityImprovementAttempts field.
// P5.5 — ArticleFeedback thumbs up/down (D-P5-8, V5-08 correction).
// SP-04 P0-11 UI — boutons feedback disabled après vote (lecture serveur).
// SP-04 P0-13 — section Historique de décision (4 champs DB reviewedBy/reviewNotes/reviewedAt/promotedToTier1At).

import {
  MESSAGE_MOTIF_FORCAGE,
  MOTIF_FORCAGE_MAX,
  MOTIF_FORCAGE_MIN,
} from "@/server/content-gen/approbation-forcee";
import { SUCCES_DEMANDE_ENVOYEE } from "@/server/content-gen/quality/demande-humaine";
import { auth } from "@/auth";
import { ThumbsUp, ThumbsDown } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import {
  approveReview,
  approveReviewEnForcant,
  approveReviewMalgreReserves,
  approveReviewMalgreScore,
  promoteToTier1,
  rejectReview,
  requestEdits,
  restaurerVersionPrecedente,
} from "@/server/actions/content-gen/review";
import { corrigerPassageRelecture } from "@/server/actions/content-gen/corriger-passage";
import { adresseFinale } from "@/server/content-gen/publication/adresse-finale";
import { CorrigerPassage } from "@/features/console-contenus/relire/CorrigerPassage";
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { lireIndexVersion, lireVersions } from "@/server/content-gen/correction/versions";
import { analyserReserves } from "@/server/content-gen/fact-check/derogation-reserves";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { PointsEnDoute } from "@/features/console-contenus/relire/PointsEnDoute";
import { pointsEnDoute } from "@/features/console-contenus/relire/points-en-doute";
import { lireBlocages } from "@/features/console-contenus/relire/contexte-blocage";
import {
  MESSAGE_PART_EN_PUBLICATION,
  NOTE_DELAI_PUBLICATION,
} from "@/features/console-contenus/relire/message";
import { listerProblemesDesFiches } from "@/server/content-gen/publication/problemes-fiches";
import { porteMarqueDerogation } from "@/server/content-gen/publication/derogation-totale";
import { seuilMinDepuisReglage } from "@/server/content-gen/quality/reglages-boucle-defauts";
import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { BoutonRepasserPorte } from "@/components/admin/content-gen/BoutonRepasserPorte";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { cheminApercuContenu } from "@/lib/apercu-contenu";
import { createPreviewToken } from "@/server/content-gen/shared/preview-token";
import {
  REVIEW_STATUS_LABELS_FR,
  contentTypeLabelFr,
} from "@/server/content-gen/shared/admin-labels";

/** Rôles autorisés à voter — identiques à ceux de la route API de feedback. */
export function rolePeutDonnerFeedback(role: string | undefined): boolean {
  const r = role ?? "reader";
  return r === "super_admin" || r === "admin" || r === "editor";
}

/** Empreinte du texte vu, renvoyée par le formulaire ; absente = comportement d'avant. */
function empreinteVue(formData: FormData): string | undefined {
  const v = formData.get("empreinteTexte");
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

interface ReviewData {
  id: string;
  jobId: string;
  status: string;
  reviewedBy?: string | null;
  reviewNotes?: string | null;
  reviewedAt?: Date | null;
  promotedToTier1At?: Date | null;
  job: {
    contentType: string;
    inputPayload?: unknown;
    anchorVilleSlug: string | null;
    qualityScore: number | null;
    seoScore: number | null;
    outputJsonRaw: unknown;
    qualityImprovementAttempts: number;
    outputBlogPostId?: string | null;
    errorMessage?: string | null;
  };
}

interface Props {
  review: ReviewData;
}

/** Texte brut d'un HTML : jamais rendu comme HTML, React l'échappe. Seul le début est envoyé au client. */
function texteBrutCourt(html: unknown, max = 1200): string {
  if (typeof html !== "string") return "";
  const brut = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return brut.length > max ? `${brut.slice(0, max)}…` : brut;
}

function pointsNonTraites(sortie: unknown): string[] {
  if (typeof sortie !== "object" || sortie === null) return [];
  const c = (sortie as Record<string, unknown>).correctionHumaine;
  if (typeof c !== "object" || c === null) return [];
  const p = (c as Record<string, unknown>).pointsNonTraites;
  return Array.isArray(p) ? p.filter((x): x is string => typeof x === "string").slice(0, 20) : [];
}

function QualityIterationsBadge({ attempts }: { attempts: number }): React.ReactElement {
  const color =
    attempts === 0
      ? "var(--color-admin-success)"
      : attempts === 1
        ? "var(--color-admin-warning)"
        : "var(--color-admin-danger)";
  return (
    <span
      style={{ color, fontWeight: 600 }}
      title={`${attempts} passage${attempts > 1 ? "s" : ""} d'amélioration qualité par l'IA`}
    >
      {attempts}x
    </span>
  );
}

export async function ReviewDetailV2({ review }: Props): Promise<React.ReactElement> {
  const id = review.id;
  const articleId = review.job.outputBlogPostId ?? null;
  const session = await auth();

  // P0-11 UI — vérifier si un feedback a déjà été soumis pour cet article
  const avisExistant: { userId?: string | null } | null =
    articleId != null
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ((await (prisma as any).articleFeedback.findFirst({ where: { articleId } })) ?? null)
      : null;
  const feedbackAlreadyExists = avisExistant !== null;
  // « Votre avis » seulement si l'auteur est la personne connectée.
  const avisEstLeMien =
    avisExistant !== null &&
    typeof session?.user?.email === "string" &&
    avisExistant.userId === session.user.email;
  // Décisions possibles : approuver, modifier, rejeter si en attente ; promouvoir si en attente ou approuvée.
  const estEnAttente = review.status === "pending";
  // Empreinte du texte AFFICHÉ, calculée ici (serveur) : 64 caractères, renvoyés tels quels par les
  // formulaires d'approbation. Le serveur la compare au texte du moment de l'envoi.
  const empreinteAffichee = empreinteSortie(review.job.outputJsonRaw);
  const peutPromouvoir = estEnAttente || review.status === "approved";
  // Lecture seule (et tout rôle que `requireAdmin` refuse) : la fiche se lit, sans bouton de décision.
  const role = (session?.user as { role?: string } | undefined)?.role;
  const peutDecider = role === undefined || rolePeutDonnerFeedback(role);

  async function corriger(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    const champ = (nom: string): string => String(formData.get(nom) ?? "");
    return corrigerPassageRelecture(
      id,
      champ("ancien"),
      champ("nouveau"),
      champ("endroit") || undefined,
      empreinteVue(formData),
      { toutes: champ("toutes") === "oui", retirerCaches: champ("retirerCaches") === "oui" },
    );
  }

  async function approve(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    return approveReview(
      id,
      formData.get("notes") ? String(formData.get("notes")) : undefined,
      empreinteVue(formData),
    );
  }
  async function approveEnForcant(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    return approveReviewEnForcant(
      id,
      String(formData.get("motifForcage") ?? ""),
      empreinteVue(formData),
    );
  }
  async function publierQuandMeme(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    // Le serveur revérifie le rôle, le motif et le texte vu ; la case est la confirmation exigée.
    if (formData.get("confirme") !== "oui") {
      return { ok: false as const, message: "Cochez la case de confirmation avant d'envoyer." };
    }
    return approveReviewEnForcant(
      id,
      String(formData.get("motifForcage") ?? ""),
      empreinteVue(formData),
      true,
    );
  }
  async function approveDespiteReserves(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    // Le serveur revérifie tout (rôle, motif, réserves) : la case à cocher n'est qu'une confirmation à l'écran.
    if (formData.get("confirme") !== "oui") {
      return { ok: false, message: "Cochez la case de confirmation avant d'envoyer." };
    }
    return approveReviewMalgreReserves(
      id,
      String(formData.get("motif") ?? ""),
      String(formData.get("reserves") ?? ""),
      empreinteVue(formData),
    );
  }
  const reserves =
    review.status === "pending" &&
    (session?.user as { role?: string } | undefined)?.role === "super_admin"
      ? analyserReserves(review.job.outputJsonRaw)
      : null;
  async function approveDespiteScore(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    // Le serveur revérifie tout (rôle, motif, note, refus absolus, plafond) : la case n'est qu'une confirmation.
    return approveReviewMalgreScore(
      id,
      String(formData.get("motif") ?? ""),
      formData.get("confirme") === "oui",
      empreinteVue(formData),
    );
  }
  const estSuperAdmin = (session?.user as { role?: string } | undefined)?.role === "super_admin";
  // Seuil : même défaut que le worker de boucle et que les actions (qui refusent, elles aussi).
  let seuilMin = seuilMinDepuisReglage(null);
  const aApprouver = review.status === "pending" || review.status === "approved";
  if (aApprouver && review.job.qualityScore !== null) {
    const reglage = await readContentGenConfigDirect<unknown>("quality_loop", {}).catch(() => ({}));
    seuilMin = seuilMinDepuisReglage(reglage);
  }
  // Sous le seuil : l'approbation ordinaire et la promotion sont MASQUÉES pour tout le monde.
  const sousSeuil =
    aApprouver && review.job.qualityScore !== null && review.job.qualityScore < seuilMin;
  async function reject(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    return rejectReview(id, String(formData.get("notes") ?? ""));
  }
  async function promote(_etat: ResultatAction | null) {
    "use server";
    return promoteToTier1(id);
  }
  async function askEdits(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    const r = await requestEdits(id, String(formData.get("comment") ?? ""));
    return r.ok ? { ok: true, message: SUCCES_DEMANDE_ENVOYEE } : r;
  }
  async function restaurer(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    // Champ absent ou non numérique : refus lisible (jamais 0 par défaut, jamais d'exception).
    const choix = lireIndexVersion(formData.get("index"));
    if (choix === null) {
      return {
        ok: false,
        message: "Aucune version choisie : rechargez la page et choisissez-en une.",
      };
    }
    return restaurerVersionPrecedente(id, choix, String(formData.get("versionDu") ?? ""));
  }
  // Lues côté serveur ; seul le strict nécessaire part au client (date, notes, titre, début du texte).
  const versionsAffichees = lireVersions(review.job.outputJsonRaw).map((v, index) => ({
    index,
    enregistreeLe: v.enregistreeLe,
    date: new Date(v.enregistreeLe).toLocaleString("fr-FR", { timeZone: "Europe/Paris" }),
    note: v.qualityScore,
    titre: typeof v.sortie.title === "string" ? v.sortie.title : "",
    extrait: texteBrutCourt(v.sortie.bodyHtml),
  }));
  const nonTraites = pointsNonTraites(review.job.outputJsonRaw);
  const adresse = adresseFinale({
    ...review.job,
    id: review.jobId,
    inputPayload: review.job.inputPayload,
  });
  const enDoute = estEnAttente
    ? pointsEnDoute(
        review.job.contentType,
        review.job.outputJsonRaw,
        adresse,
        await lireBlocages(id),
      )
    : [];
  // « Publier quand même » (super_admin) : la liste complète de ce que la publication ignorera.
  let problemes: string[] = [];
  if (estSuperAdmin && estEnAttente) {
    // Seuil illisible : la liste le dit (« Contrôle impossible à lire »).
    const seuilLu = await readContentGenConfigDirect<unknown>("quality_loop", {})
      .then(seuilMinDepuisReglage)
      .catch(() => null);
    const listes = await listerProblemesDesFiches(
      [{ ...review.job, reviewId: id, jobId: review.jobId, inputPayload: review.job.inputPayload }],
      { seuil: seuilLu },
    );
    problemes = listes.get(id) ?? [];
  }
  // Retour de « Publier quand même » : le formulaire est démonté dès que la fiche est approuvée.
  const partEnPublication =
    review.status === "approved" && !articleId && porteMarqueDerogation(review.reviewNotes);
  const sortieSansVersions: Record<string, unknown> =
    typeof review.job.outputJsonRaw === "object" &&
    review.job.outputJsonRaw !== null &&
    !Array.isArray(review.job.outputJsonRaw)
      ? { ...(review.job.outputJsonRaw as Record<string, unknown>) }
      : {};
  delete sortieSansVersions.versionsPrecedentes;
  async function submitFeedback(formData: FormData) {
    "use server";
    if (!articleId) return;
    const session = await auth();
    if (!session?.user?.email) return;
    // Même contrôle de rôle que POST /api/admin/content-gen/articles/[id]/feedback :
    // une session seule ne suffit pas (un `reader` ou un compte non admin ne vote pas).
    if (!rolePeutDonnerFeedback((session.user as { role?: string }).role)) return;
    const type = formData.get("type") as string;
    if (type !== "up" && type !== "down") return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (prisma as any).articleFeedback.create({
      data: {
        articleId,
        userId: session.user.email,
        type,
        comment: null,
      },
    });
  }

  return (
    <AdminPageShell>
      {partEnPublication ? (
        <p role="status" className="admin-meta-block">
          {MESSAGE_PART_EN_PUBLICATION} {NOTE_DELAI_PUBLICATION}
        </p>
      ) : null}
      <AdminPageHeader
        title={`Relecture · ${contentTypeLabelFr(review.job.contentType)}${review.job.anchorVilleSlug ? ` · ${review.job.anchorVilleSlug}` : ""}`}
        description={`Statut : ${REVIEW_STATUS_LABELS_FR[review.status as keyof typeof REVIEW_STATUS_LABELS_FR] ?? review.status} · Qualité ${review.job.qualityScore ?? "—"}/100 · SEO ${review.job.seoScore ?? "—"}/100`}
      />

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Aperçu de l&apos;article</h2>
        <p className="admin-meta-block">
          Améliorations qualité automatiques :{" "}
          <QualityIterationsBadge attempts={review.job.qualityImprovementAttempts} />
        </p>
        {review.job.outputJsonRaw ? (
          <iframe
            src={cheminApercuContenu(review.jobId, createPreviewToken(review.jobId))}
            sandbox="allow-same-origin"
            title="Aperçu contenu"
            className="h-[600px] w-full rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]"
          />
        ) : (
          <p className="admin-meta">
            Le contenu n&apos;est pas encore généré — revenez dans quelques minutes.
          </p>
        )}
      </AdminCard>

      {enDoute.length > 0 ? (
        <AdminCard className="mb-[var(--space-admin-5)]">
          <PointsEnDoute points={enDoute} />
        </AdminCard>
      ) : null}

      {nonTraites.length > 0 ? (
        <AdminCard className="mb-[var(--space-admin-5)]">
          <h2 className="admin-h2">Points non traités</h2>
          <p className="admin-meta-block">
            La correction n&apos;a pas pu faire ces demandes : à faire à la main ou à redemander.
          </p>
          <ul className="list-disc pl-5">
            {nonTraites.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </AdminCard>
      ) : null}

      {versionsAffichees.length > 0 ? (
        <AdminCard className="mb-[var(--space-admin-5)]">
          <h2 className="admin-h2">Version d&apos;avant</h2>
          <p className="admin-meta-block">
            Le texte d&apos;avant la dernière modification est gardé. Le remettre échange les deux :
            rien n&apos;est publié, la fiche reste à relire.
          </p>
          {versionsAffichees.map((v) => (
            <details key={v.index} className="mb-[var(--space-admin-3)]">
              <summary className="cursor-pointer font-bold">
                {`Version du ${v.date} · note ${v.note ?? "—"}/100`}
              </summary>
              {v.titre ? <p className="admin-meta-block">{v.titre}</p> : null}
              <p className="admin-meta-block whitespace-pre-wrap">{v.extrait}</p>
              {estEnAttente && peutDecider ? (
                <FormulaireAvecRefus action={restaurer}>
                  <input type="hidden" name="index" value={v.index} />
                  <input type="hidden" name="versionDu" value={v.enregistreeLe} />
                  <SubmitButton className="admin-button" pendingLabel="Remise en cours…">
                    Remettre cette version
                  </SubmitButton>
                </FormulaireAvecRefus>
              ) : null}
            </details>
          ))}
        </AdminCard>
      ) : null}

      <AdminCard className="mb-[var(--space-admin-5)]">
        <details>
          <summary className="cursor-pointer font-bold">Données techniques (JSON — avancé)</summary>
          <pre className="mt-[var(--space-admin-3)] max-h-[300px] overflow-auto text-[length:var(--text-admin-xs)] whitespace-pre-wrap">
            {JSON.stringify(sortieSansVersions, null, 2)}
          </pre>
        </details>
      </AdminCard>

      {articleId && (
        <AdminCard className="mb-[var(--space-admin-5)]">
          <h2 className="admin-h2">Avis éditorial</h2>
          <p className="admin-meta-block">
            Donnez un retour rapide sur la qualité globale de cet article pour améliorer les futures
            générations.
          </p>
          {feedbackAlreadyExists ? (
            <p className="admin-meta-block text-[color:var(--color-admin-success)]">
              {avisEstLeMien
                ? "Votre avis a bien été enregistré pour cet article."
                : "Un avis a déjà été donné pour cet article."}
            </p>
          ) : (
            <div className="flex gap-[var(--space-admin-4)]">
              <form action={submitFeedback}>
                <input type="hidden" name="type" value="up" />
                <button
                  type="submit"
                  className="admin-button"
                  aria-label="Feedback positif — article de bonne qualité"
                  title="Bon article"
                  disabled={feedbackAlreadyExists}
                >
                  <ThumbsUp size={14} aria-hidden="true" /> Bon
                </button>
              </form>
              <form action={submitFeedback}>
                <input type="hidden" name="type" value="down" />
                <button
                  type="submit"
                  className="admin-button-ghost"
                  aria-label="Feedback négatif — article à améliorer"
                  title="À améliorer"
                  disabled={feedbackAlreadyExists}
                >
                  <ThumbsDown size={14} aria-hidden="true" /> À améliorer
                </button>
              </form>
            </div>
          )}
        </AdminCard>
      )}

      {/* P0-13 — Historique de décision (4 champs DB) */}
      {review.reviewedBy || review.reviewNotes || review.reviewedAt || review.promotedToTier1At ? (
        <AdminCard className="mb-[var(--space-admin-5)]">
          <h2 className="admin-h2">Historique de décision</h2>
          <ul className="admin-inline-list">
            {review.reviewedBy ? (
              <li>
                <strong>Révisé par :</strong> {review.reviewedBy}
              </li>
            ) : null}
            {review.reviewedAt ? (
              <li>
                <strong>Révisé le :</strong>{" "}
                {new Date(review.reviewedAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}
              </li>
            ) : null}
            {review.promotedToTier1At ? (
              <li>
                <strong>Rendu visible sur Google le :</strong>{" "}
                {new Date(review.promotedToTier1At).toLocaleString("fr-FR", {
                  timeZone: "Europe/Paris",
                })}
              </li>
            ) : null}
            {review.reviewNotes ? (
              <li>
                <strong>Notes :</strong> {review.reviewNotes}
              </li>
            ) : null}
          </ul>
        </AdminCard>
      ) : null}

      <AdminCard>
        <h2 className="admin-h2">Actions de revue</h2>

        {!peutDecider ? (
          <p className="admin-meta-block" role="note">
            Votre rôle permet de lire cette fiche, pas d&apos;y décider.
          </p>
        ) : null}

        {sousSeuil && !estSuperAdmin ? (
          <p className="admin-meta-block" role="note">
            La note qualité ({review.job.qualityScore}/100) est sous le seuil minimum ({seuilMin}) :
            l&apos;approbation et la promotion sont fermées. Seul un super_admin peut publier malgré
            le score.
          </p>
        ) : null}

        {!estEnAttente && !peutPromouvoir ? (
          <p className="admin-meta-block" role="note">
            {`Cette fiche a déjà été traitée (${
              REVIEW_STATUS_LABELS_FR[review.status as keyof typeof REVIEW_STATUS_LABELS_FR] ??
              review.status
            }). Il n'y a plus rien à décider ici.`}
          </p>
        ) : null}

        {peutDecider && estEnAttente ? (
          <CorrigerPassage action={corriger} empreinte={empreinteAffichee} adresse={adresse} />
        ) : null}

        {peutDecider && estEnAttente && !sousSeuil ? (
          <FormulaireAvecRefus action={approve} className="mb-[var(--space-admin-6)]">
            <div className="admin-field">
              <label htmlFor="approve-notes" className="admin-label">
                Notes d&apos;approbation (optionnelles)
              </label>
              <input id="approve-notes" name="notes" className="admin-input" />
            </div>
            {empreinteAffichee ? (
              <input type="hidden" name="empreinteTexte" value={empreinteAffichee} />
            ) : null}
            {/* Fix 2026-08-15 (audit e2e, E6) — l'ancien libellé « (en ligne, non
              indexé) » mentait : depuis la décision du 2026-06-16 (« tout contenu
              publié doit être indexé »), `approveReview` publie en tier-1
              INDEXABLE (`enqueuePublish(id, true)`), exactement comme le bouton
              ci-dessous. Le libellé dit désormais la vérité — le comportement de
              publication, lui, est inchangé (décision de Will). */}
            <SubmitButton className="admin-button" pendingLabel="Envoi…">
              Approuver et publier (visible sur Google)
            </SubmitButton>
          </FormulaireAvecRefus>
        ) : null}

        {peutDecider && estEnAttente && estSuperAdmin ? (
          <details className="mb-[var(--space-admin-6)]">
            <summary className="admin-link">Publier quand même</summary>
            <FormulaireAvecRefus action={publierQuandMeme}>
              <p className="admin-meta-block">
                Publie l&apos;article quel que soit le résultat des contrôles. Restent refusés : un
                texte absent ou en cours de réécriture, un texte qui a changé depuis cet affichage,
                une fiche déjà traitée. Votre identité, la date, votre motif et la liste ci-dessous
                sont enregistrés.
              </p>
              {problemes.length > 0 ? (
                <ul className="admin-meta-block list-disc pl-5">
                  {problemes.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              ) : (
                <p className="admin-meta-block">Aucun problème relevé sur ce texte.</p>
              )}
              <label htmlFor="motif-forcage" className="admin-label">
                Motif (obligatoire)
              </label>
              <textarea
                id="motif-forcage"
                name="motifForcage"
                required
                minLength={MOTIF_FORCAGE_MIN}
                maxLength={MOTIF_FORCAGE_MAX}
                rows={3}
                title={MESSAGE_MOTIF_FORCAGE}
                className="admin-input"
              />
              {empreinteAffichee ? (
                <input type="hidden" name="empreinteTexte" value={empreinteAffichee} />
              ) : null}
              <label className="admin-label" htmlFor="derogation-confirme">
                <input
                  id="derogation-confirme"
                  type="checkbox"
                  name="confirme"
                  value="oui"
                  required
                />{" "}
                J&apos;ai lu ces points, je publie quand même
              </label>
              <SubmitButton className="admin-button" pendingLabel="Publication…">
                Publier quand même
              </SubmitButton>
              <p className="admin-meta-block">{NOTE_DELAI_PUBLICATION}</p>
            </FormulaireAvecRefus>
          </details>
        ) : null}

        {peutDecider && estEnAttente && !estSuperAdmin ? (
          <details className="mb-[var(--space-admin-6)]">
            <summary className="admin-link">Approuver quand même</summary>
            <FormulaireAvecRefus action={approveEnForcant}>
              <p className="admin-meta-block">
                Publie tout de suite, sans tenir compte de la porte qualité (ni la forme, ni le
                fond). Les interdits de publication de la marque et les faits contredits restent
                bloquants. Votre nom, la date et votre motif sont notés au journal.
              </p>
              <label htmlFor="motif-forcage" className="admin-label">
                Motif (obligatoire)
              </label>
              <textarea
                id="motif-forcage"
                name="motifForcage"
                required
                minLength={MOTIF_FORCAGE_MIN}
                maxLength={MOTIF_FORCAGE_MAX}
                rows={3}
                title={MESSAGE_MOTIF_FORCAGE}
                className="admin-input"
              />
              {empreinteAffichee ? (
                <input type="hidden" name="empreinteTexte" value={empreinteAffichee} />
              ) : null}
              <SubmitButton className="admin-button" pendingLabel="Publication…">
                Oui, approuver et publier
              </SubmitButton>
            </FormulaireAvecRefus>
          </details>
        ) : null}

        {peutDecider &&
        estEnAttente &&
        !sousSeuil &&
        reserves &&
        reserves.etat === "avec_reserve" ? (
          <FormulaireAvecRefus
            action={approveDespiteReserves}
            className="mb-[var(--space-admin-6)]"
            ariaLabelledBy="reserves-titre"
          >
            <h3 id="reserves-titre" className="admin-h2">
              Publier malgré les réserves
            </h3>
            <p className="admin-meta-block">
              La vérification des faits n&apos;a contredit aucune affirmation, mais{" "}
              <strong>{reserves.nonVerifiees}</strong> n&apos;ont pas pu être vérifiée(s)
              {reserves.phrases.length > 0 ? " :" : "."}
            </p>
            {reserves.phrases.length > 0 ? (
              <ul className="admin-meta-block">
                {reserves.phrases.map((phrase) => (
                  <li key={phrase}>« {phrase} »</li>
                ))}
              </ul>
            ) : null}
            <input type="hidden" name="reserves" value={reserves.empreinteReserves} />
            {empreinteAffichee ? (
              <input type="hidden" name="empreinteTexte" value={empreinteAffichee} />
            ) : null}
            <div className="admin-field">
              <label htmlFor="reserves-motif" className="admin-label">
                Motif (obligatoire, 30 caractères au moins) : il sera enregistré avec votre nom et
                la date
              </label>
              <textarea
                id="reserves-motif"
                name="motif"
                rows={3}
                minLength={30}
                maxLength={1000}
                required
                className="admin-input"
              />
            </div>
            <label className="admin-label" htmlFor="reserves-confirme">
              <input id="reserves-confirme" type="checkbox" name="confirme" value="oui" required />{" "}
              Je confirme : cet article sera publié sous ma responsabilité, avec ces affirmations
              non vérifiées. La mention IA reste affichée sur l&apos;article, et tous les autres
              contrôles d&apos;Axion-IA.com (doctrine, coupe-circuit, plafond du jour, porte
              qualité) s&apos;appliquent encore.
            </label>
            <SubmitButton className="admin-button-ghost" pendingLabel="Envoi…">
              Publier malgré les réserves
            </SubmitButton>
          </FormulaireAvecRefus>
        ) : null}

        {sousSeuil && estSuperAdmin && estEnAttente ? (
          <BoutonRepasserPorte reviewId={review.id} />
        ) : null}

        {sousSeuil && estSuperAdmin && estEnAttente ? (
          <FormulaireAvecRefus
            action={approveDespiteScore}
            className="mb-[var(--space-admin-6)]"
            ariaLabelledBy="score-titre"
          >
            <h3 id="score-titre" className="admin-h2">
              Publier malgré le score
            </h3>
            {empreinteAffichee ? (
              <input type="hidden" name="empreinteTexte" value={empreinteAffichee} />
            ) : null}
            <p className="admin-meta-block">
              La note qualité de cet article est <strong>{review.job.qualityScore}</strong>/100,
              sous le seuil minimum de la boucle (<strong>{seuilMin}</strong>). Un article à la
              fois, jamais en masse. Refus sans exception : tout critère de la porte qualité en
              échec ou non évalué (doctrine et interdits, faits canoniques et prix, auteur et dates,
              texte caché), verdict de la porte antérieur au texte actuel, interdit de publication
              dans le texte, vérification des faits non réussie, plafond de publications du jour
              atteint ou illisible.
            </p>
            <div className="admin-field">
              <label htmlFor="score-motif" className="admin-label">
                Motif (obligatoire, 20 caractères au moins) : il sera enregistré avec votre nom, la
                date et la note
              </label>
              <textarea
                id="score-motif"
                name="motif"
                rows={3}
                minLength={20}
                maxLength={1000}
                required
                className="admin-input"
              />
            </div>
            <label className="admin-label" htmlFor="score-confirme">
              <input id="score-confirme" type="checkbox" name="confirme" value="oui" required /> Je
              confirme : cet article sera publié sous ma responsabilité malgré sa note. Les autres
              contrôles (coupe-circuit, plafond du jour, porte qualité) s&apos;appliquent encore.
            </label>
            <SubmitButton className="admin-button-ghost" pendingLabel="Envoi…">
              Publier malgré le score
            </SubmitButton>
          </FormulaireAvecRefus>
        ) : null}

        {peutDecider && peutPromouvoir && !sousSeuil ? (
          <FormulaireAvecRefus action={promote} className="mb-[var(--space-admin-6)]">
            <p className="admin-meta-block">
              Approuve l&apos;article ET le rend <strong>visible sur Google</strong> (indexable) :
              il pourra apparaître dans les résultats de recherche une fois publié.
            </p>
            <SubmitButton className="admin-button" pendingLabel="Envoi…">
              Approuver + rendre visible sur Google
            </SubmitButton>
          </FormulaireAvecRefus>
        ) : null}

        {peutDecider && estEnAttente ? (
          <FormulaireAvecRefus action={askEdits} className="mb-[var(--space-admin-6)]">
            <div className="admin-field">
              <label htmlFor="edits-comment" className="admin-label">
                Demander des modifications — l&apos;IA régénère le contenu (10 caractères min)
              </label>
              <textarea
                id="edits-comment"
                name="comment"
                rows={4}
                minLength={10}
                maxLength={5000}
                required
                className="admin-input"
                placeholder="Ex. « Réécrire la section H2 #2 en restant AxionIA-centric, ajouter 200 mots sur la formation collective. »"
              />
            </div>
            <SubmitButton className="admin-button-ghost" pendingLabel="Envoi…">
              Demander des modifications
            </SubmitButton>
          </FormulaireAvecRefus>
        ) : null}

        {peutDecider && estEnAttente ? (
          <FormulaireAvecRefus action={reject}>
            <div className="admin-field">
              <label htmlFor="reject-notes" className="admin-label">
                Notes de rejet (min 5 caractères)
              </label>
              <textarea
                id="reject-notes"
                name="notes"
                rows={4}
                minLength={5}
                required
                className="admin-input"
              />
            </div>
            <SubmitButton className="admin-button-ghost" pendingLabel="Envoi…">
              Rejeter
            </SubmitButton>
          </FormulaireAvecRefus>
        ) : null}
      </AdminCard>
    </AdminPageShell>
  );
}
