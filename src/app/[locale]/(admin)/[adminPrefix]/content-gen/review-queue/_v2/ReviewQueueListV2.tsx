// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Review queue list V2 — AdminPageShell + AdminPageHeader + AdminCard.
// Track 2 migration (juin 2026) : table `.admin-table` → <AdminTable>,
// badge statut → <AdminBadge>. Le formulaire de filtres garde les classes
// utilitaires admin.css (legit — pas de composant filtre dédié).

import Link from "next/link";
import { cleFiche, lienFiche } from "@/features/console-contenus/liens";
import {
  MESSAGE_MOTIF_FORCAGE,
  MOTIF_FORCAGE_MAX,
  MOTIF_FORCAGE_MIN,
} from "@/server/content-gen/approbation-forcee";
import {
  AdminPageShell,
  AdminPageHeader,
  AdminCard,
  AdminTable,
  AdminBadge,
  AdminEmptyState,
  AdminPagination,
} from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import {
  approveReview,
  approveReviewEnForcant,
  listReviewPaginated,
  rejectReview,
} from "@/server/actions/content-gen/review";
import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { formatDateFr } from "@/lib/format-date-fr";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { motifRetenuePorte } from "@/server/content-gen/porte-qualite/libelles";
import { seuilMinDepuisReglage } from "@/server/content-gen/quality/reglages-boucle-defauts";
import {
  REVIEW_STATUS_LABELS_FR,
  REVIEW_STATUS_TONE,
  contentTypeLabelFr,
} from "@/server/content-gen/shared/admin-labels";
import type { ReviewStatus } from "../../../../../../../../prisma/generated/client";

const STATUSES: ReadonlyArray<ReviewStatus> = [
  "pending",
  "approved",
  "rejected",
  "needs_edits",
  "promoted_t1",
];

interface Props {
  adminPrefix: string;
  searchParams: Record<string, string | undefined>;
}

/** Filtre inconnu → « en attente » ; page = entier >= 1 (« 2.5 », « -3 », « abc » → page 1). */
export function lireFiltresReview(sp: Record<string, string | undefined>): {
  readonly status: ReviewStatus;
  readonly page: number;
} {
  const status: ReviewStatus = STATUSES.find((s) => s === sp["status"]) ?? "pending";
  const brute = sp["page"] ?? "";
  const page = /^\d{1,5}$/.test(brute) && Number(brute) >= 1 ? Number(brute) : 1;
  return { status, page };
}

/** Le super_admin peut publier malgré un refus : le message le renvoie vers la page de détail. */
async function refusPourSuperAdmin(r: ResultatAction): Promise<ResultatAction> {
  "use server";
  if (r.ok) return r;
  // Chargé au seul refus : l'écran ne dépend pas de l'authentification pour se rendre.
  const { auth } = await import("@/auth");
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (session?.user?.role !== "super_admin") return r;
  const sansJamais = r.message.replace(
    /même en forçant, ce texte ne part pas/gi,
    "l'approbation ordinaire ne publie pas ce texte",
  );
  return {
    ...r,
    message: `${sansJamais} Pour publier quand même, ouvrez « Détail » sur cette ligne.`,
  };
}

export async function ReviewQueueListV2({
  adminPrefix,
  searchParams: sp,
}: Props): Promise<React.ReactElement> {
  const { status, page } = lireFiltresReview(sp);
  const { rows, total, totalPages } = await listReviewPaginated(status, page);
  const base = `/fr/${adminPrefix}/content-gen/review-queue`;
  // Même seuil que les actions (qui refusent, elles aussi) : sous le seuil, pas de bouton « Approuver ».
  const reglage = await readContentGenConfigDirect<unknown>("quality_loop", {}).catch(() => ({}));
  const seuilMin = seuilMinDepuisReglage(reglage);

  async function approve(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    // Le refus (sous le seuil, etc.) est renvoyé et affiché dans le formulaire, jamais ignoré.
    return refusPourSuperAdmin(await approveReview(String(formData.get("id"))));
  }
  async function approveEnForcant(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    return refusPourSuperAdmin(
      await approveReviewEnForcant(
        String(formData.get("id")),
        String(formData.get("motifForcage") ?? ""),
      ),
    );
  }
  async function reject(_etat: ResultatAction | null, formData: FormData) {
    "use server";
    // Fiche déjà traitée : le refus est renvoyé et affiché, jamais ignoré.
    return rejectReview(
      String(formData.get("id")),
      String(formData.get("notes") ?? "Rejet sans note"),
    );
  }

  type ReviewRow = (typeof rows)[number];
  const columns: ReadonlyArray<AdminTableColumn<ReviewRow>> = [
    { key: "date", header: "Date", cell: (r) => formatDateFr(r.createdAt) },
    // Audit UX 2026-08-01 (Défaut 1, P0) — sans titre, impossible de savoir ce
    // qu'on approuve/rejette sans ouvrir chaque ligne. Le titre porte le lien
    // de détail (même page que le bouton « Détail » de `rowAction` ci-dessous).
    {
      key: "title",
      header: "Titre",
      cell: (r) => {
        const motif = r.status === "pending" ? motifRetenuePorte(r.reviewNotes) : null;
        return (
          <>
            {/* À relire : la fiche (rendu du site) d'abord ; « Détail » garde toutes les actions. */}
            <Link
              href={
                r.status === "pending"
                  ? lienFiche(adminPrefix, cleFiche("j", r.jobId))
                  : `${base}/${r.id}`
              }
              className="admin-link"
            >
              {r.jobTitle ?? "Titre indisponible"}
            </Link>
            {motif ? (
              <p role="status" className="admin-meta-block">
                {motif}
              </p>
            ) : null}
          </>
        );
      },
    },
    {
      key: "type",
      header: "Type",
      cell: (r) => <span title={r.jobContentType}>{contentTypeLabelFr(r.jobContentType)}</span>,
    },
    { key: "ville", header: "Ville", cell: (r) => r.jobAnchorVille ?? "—" },
    { key: "quality", header: "Qualité", cell: (r) => r.jobQualityScore ?? "—" },
    { key: "seo", header: "SEO", cell: (r) => r.jobSeoScore ?? "—" },
    {
      key: "status",
      header: "Statut",
      cell: (r) => (
        <AdminBadge tone={REVIEW_STATUS_TONE[r.status] ?? "neutral"}>
          {REVIEW_STATUS_LABELS_FR[r.status] ?? r.status}
        </AdminBadge>
      ),
    },
  ];

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="File de relecture"
        description={`${total} contenu${total > 1 ? "s" : ""} · ${REVIEW_STATUS_LABELS_FR[status] ?? status} — page ${Math.min(page, totalPages)}/${totalPages}`}
      />

      <AdminCard className="mb-[var(--space-admin-5)]">
        <form className="admin-filters">
          <div className="admin-filters-grid">
            <div className="admin-field">
              <label htmlFor="status" className="admin-label">
                Statut
              </label>
              <select id="status" name="status" defaultValue={status} className="admin-input">
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {REVIEW_STATUS_LABELS_FR[s] ?? s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="admin-filters-actions">
            <button type="submit" className="admin-button-secondary">
              Filtrer
            </button>
          </div>
        </form>
      </AdminCard>

      {rows.length === 0 && total > 0 ? (
        <AdminEmptyState
          title="Cette page n'existe pas."
          description={`Il y a ${total} contenu${total > 1 ? "s" : ""} sur ${totalPages} page${totalPages > 1 ? "s" : ""} seulement.`}
          primaryAction={
            <Link href={`${base}?status=${status}`} className="admin-button-secondary">
              Revenir à la page 1
            </Link>
          }
        />
      ) : rows.length === 0 ? (
        <AdminEmptyState title="Aucun contenu en revue." />
      ) : (
        <AdminTable
          columns={columns}
          rows={rows}
          getRowId={(r) => r.id}
          caption="Liste des contenus en revue"
          className="mb-[var(--space-admin-5)]"
          rowAction={(r) => (
            <>
              <Link href={`${base}/${r.id}`} className="admin-button-ghost">
                Détail
              </Link>{" "}
              {r.status === "pending" ? (
                <>
                  {typeof r.jobQualityScore === "number" && r.jobQualityScore < seuilMin ? (
                    <>
                      <span className="admin-meta" title={`Note sous le seuil (${seuilMin})`}>
                        Sous le seuil ({seuilMin}) : la note est trop basse pour l&apos;approbation
                        ordinaire.
                      </span>{" "}
                      <details className="inline">
                        <summary className="admin-link">Approuver quand même</summary>
                        <FormulaireAvecRefus action={approveEnForcant} className="inline">
                          <input type="hidden" name="id" value={r.id} />
                          <span className="admin-meta">
                            Publie sans tenir compte de la porte qualité.{" "}
                          </span>
                          <label htmlFor={`motif-forcage-${r.id}`} className="admin-label">
                            Motif (obligatoire)
                          </label>
                          <textarea
                            id={`motif-forcage-${r.id}`}
                            name="motifForcage"
                            required
                            minLength={MOTIF_FORCAGE_MIN}
                            maxLength={MOTIF_FORCAGE_MAX}
                            rows={2}
                            title={MESSAGE_MOTIF_FORCAGE}
                            className="admin-input"
                          />
                          <SubmitButton
                            variant="ghost"
                            pendingLabel="Publication…"
                            ariaLabel={`Approuver quand même la review ${r.id}`}
                          >
                            Oui, approuver et publier
                          </SubmitButton>
                        </FormulaireAvecRefus>
                      </details>
                    </>
                  ) : (
                    <FormulaireAvecRefus
                      action={approve}
                      className="inline"
                      confirmation="Approuver cet article ? Il partira en publication."
                    >
                      <input type="hidden" name="id" value={r.id} />
                      <SubmitButton
                        variant="ghost"
                        pendingLabel="Approbation…"
                        ariaLabel={`Approuver la review ${r.id}`}
                      >
                        Approuver
                      </SubmitButton>
                    </FormulaireAvecRefus>
                  )}{" "}
                  <FormulaireAvecRefus
                    action={reject}
                    className="inline"
                    confirmation="Rejeter cet article ? Il ne sera pas publié."
                  >
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="notes" value="Rejet rapide via liste" />
                    <SubmitButton
                      variant="ghost"
                      pendingLabel="Rejet…"
                      ariaLabel={`Rejeter la review ${r.id}`}
                    >
                      Rejeter
                    </SubmitButton>
                  </FormulaireAvecRefus>
                </>
              ) : null}
            </>
          )}
        />
      )}

      <AdminPagination
        page={page}
        totalPages={totalPages}
        baseHref={base}
        preservedParams={{ status }}
      />
    </AdminPageShell>
  );
}
