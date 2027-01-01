// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Publications list V2 — AdminPageShell + AdminPageHeader + AdminCard.
// Server Actions archive/demote/rollback/unarchive préservées.
// SP-04 P0-9 — pagination prev/next + indicateur Page X / Y.

import Link from "next/link";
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
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { prisma } from "@/lib/prisma";
import { formatDateFr } from "@/lib/format-date-fr";
import { resolveArticleRoute } from "@/server/content-gen/blog/resolve-article-route";
import {
  archiveArticle,
  demoteArticle,
  rollbackArticle,
  unarchiveArticle,
} from "@/server/actions/content-gen/article";
import {
  INDEXATION_TIER_LABELS_FR,
  INDEXATION_TIER_HELP_FR,
  ARTICLE_STATUS_LABELS_FR,
  articlePublicationBadge,
} from "@/server/content-gen/shared/admin-labels";

const PAGE_SIZE = 100;

interface Props {
  adminPrefix: string;
  searchParams: { status?: string; tier?: string; page?: string };
  /** Faux : compte sans droit d'agir (mêmes rôles que `requireAdmin`), aucun bouton d'action. */
  peutAgir?: boolean;
}

export async function PublicationsV2({
  adminPrefix,
  searchParams: sp,
  peutAgir = true,
}: Props): Promise<React.ReactElement> {
  const where: {
    generatedByJobId?: { not: null };
    status?: "published" | "draft" | "archived";
    indexationTier?: "tier_1_indexable" | "tier_2_noindex_follow" | "tier_3_noindex_nofollow";
  } = {
    generatedByJobId: { not: null },
  };
  if (sp.status === "published" || sp.status === "draft" || sp.status === "archived") {
    where.status = sp.status;
  } else {
    where.status = "published";
  }
  if (
    sp.tier === "tier_1_indexable" ||
    sp.tier === "tier_2_noindex_follow" ||
    sp.tier === "tier_3_noindex_nofollow"
  ) {
    where.indexationTier = sp.tier;
  }

  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const skip = (page - 1) * PAGE_SIZE;

  const [total, recent] = await Promise.all([
    prisma.article.count({ where }),
    prisma.article.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip,
      take: PAGE_SIZE,
      include: {
        translations: { where: { locale: "fr" }, take: 1, select: { title: true, slug: true } },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const base = `/fr/${adminPrefix}/content-gen/publications`;

  type ArticleRow = (typeof recent)[number];

  const columns: ReadonlyArray<AdminTableColumn<ArticleRow>> = [
    {
      key: "publishedAt",
      header: "Publié le",
      cell: (a) => formatDateFr(a.publishedAt),
    },
    {
      key: "title",
      header: "Titre",
      cell: (a) => {
        const t = a.translations[0];
        return t ? (
          <>
            {/* 🔴 `slice(0, 70)` coupait le titre SANS points de suspension et
                sans infobulle : rien n'indiquait qu'il était incomplet. */}
            <Link
              href={`${base}/${a.id}/edit?ancien=1`}
              className="admin-link block max-w-md truncate"
              title={t.title}
            >
              {t.title}
            </Link>
            <br />
            <code className="text-[length:var(--text-admin-xs)]">{t.slug}</code>
            {a.status === "published" ? (
              <>
                {" · "}
                <a
                  href={`/fr/${resolveArticleRoute({
                    isNews: a.isNews,
                    templateVariant: a.templateVariant,
                    slug: t.slug,
                  })}/${t.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="admin-link text-[length:var(--text-admin-xs)]"
                >
                  Voir en ligne ↗
                </a>
              </>
            ) : null}
          </>
        ) : (
          "—"
        );
      },
    },
    {
      key: "state",
      header: "État",
      cell: (a) => {
        const badge = articlePublicationBadge(a.status);
        return <AdminBadge tone={badge.tone}>{badge.label}</AdminBadge>;
      },
    },
    {
      key: "tier",
      header: "Visibilité Google",
      cell: (a) => (
        <span title={INDEXATION_TIER_HELP_FR[a.indexationTier]}>
          {INDEXATION_TIER_LABELS_FR[a.indexationTier]}
        </span>
      ),
    },
    { key: "quality", header: "Qualité", cell: (a) => a.qualityScore ?? "—" },
    { key: "seo", header: "SEO", cell: (a) => a.seoScore ?? "—" },
  ];

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Publications"
        description={`${total} article${total > 1 ? "s" : ""} · ${ARTICLE_STATUS_LABELS_FR[where.status ?? "published"] ?? where.status}${where.indexationTier ? ` · ${INDEXATION_TIER_LABELS_FR[where.indexationTier]}` : ""} · page ${page}/${totalPages}`}
        actions={
          <a
            href={`/api/content-gen/export?type=articles${sp.status ? `&status=${sp.status}` : ""}${sp.tier ? `&tier=${sp.tier}` : ""}`}
            className="admin-button-ghost"
            title="Export CSV avec filtres actifs"
          >
            Export CSV
          </a>
        }
      />

      <AdminCard className="mb-[var(--space-admin-5)]">
        <form className="admin-filters">
          <div className="admin-filters-grid">
            <div className="admin-field">
              <label htmlFor="status" className="admin-label">
                Statut
              </label>
              <select
                id="status"
                name="status"
                defaultValue={sp.status ?? "published"}
                className="admin-input"
              >
                <option value="published">Publié (en ligne)</option>
                <option value="draft">Brouillon (dépublié)</option>
                <option value="archived">Archivé</option>
              </select>
            </div>
            <div className="admin-field">
              <label htmlFor="tier" className="admin-label">
                Visibilité Google
              </label>
              <select id="tier" name="tier" defaultValue={sp.tier ?? ""} className="admin-input">
                <option value="">Toutes</option>
                <option value="tier_1_indexable">
                  {INDEXATION_TIER_LABELS_FR.tier_1_indexable}
                </option>
                <option value="tier_2_noindex_follow">
                  {INDEXATION_TIER_LABELS_FR.tier_2_noindex_follow}
                </option>
                <option value="tier_3_noindex_nofollow">
                  {INDEXATION_TIER_LABELS_FR.tier_3_noindex_nofollow}
                </option>
              </select>
            </div>
          </div>
          <input type="hidden" name="ancien" value="1" />
          <div className="admin-filters-actions">
            <button type="submit" className="admin-button-secondary">
              Filtrer
            </button>
            <Link href={`${base}?ancien=1`} className="admin-button-ghost">
              Réinitialiser
            </Link>
          </div>
        </form>
      </AdminCard>

      <AdminCard variant="compact" className="mb-0">
        {recent.length === 0 && total > 0 ? (
          <AdminEmptyState
            title="Cette page n'existe pas."
            description={`Il y a ${total} article${total > 1 ? "s" : ""} sur ${totalPages} page${totalPages > 1 ? "s" : ""} seulement.`}
            primaryAction={
              <Link
                href={`${base}?ancien=1&status=${where.status}${where.indexationTier ? `&tier=${where.indexationTier}` : ""}`}
                className="admin-button-secondary"
              >
                Revenir à la page 1
              </Link>
            }
          />
        ) : recent.length === 0 ? (
          <AdminEmptyState title="Aucune publication." />
        ) : (
          <AdminTable
            columns={columns}
            rows={recent}
            getRowId={(a) => a.id}
            caption="Liste des publications content-gen"
            {...(peutAgir
              ? {
                  rowAction: (a: ArticleRow) => (
                    <ActionsCell
                      articleId={a.id}
                      status={a.status}
                      tier={a.indexationTier}
                      adminPrefix={adminPrefix}
                    />
                  ),
                }
              : {})}
          />
        )}

        {/* Pagination P0-9 */}
        <AdminPagination
          page={page}
          totalPages={totalPages}
          baseHref={base}
          preservedParams={{ ancien: "1", status: sp.status, tier: sp.tier }}
        />
      </AdminCard>
    </AdminPageShell>
  );
}

function ActionsCell({
  articleId,
  status,
  tier,
  adminPrefix,
}: {
  readonly articleId: string;
  readonly status: "draft" | "published" | "archived";
  readonly tier: "tier_1_indexable" | "tier_2_noindex_follow" | "tier_3_noindex_nofollow";
  readonly adminPrefix: string;
}) {
  async function doDemote(_etat: ResultatAction | null): Promise<ResultatAction> {
    "use server";
    // Le refus (article introuvable, mauvais statut, porte qualité) est renvoyé et affiché.
    return demoteArticle(articleId);
  }
  async function doArchive(_etat: ResultatAction | null): Promise<ResultatAction> {
    "use server";
    // Le refus (article introuvable, mauvais statut, porte qualité) est renvoyé et affiché.
    return archiveArticle(articleId);
  }
  async function doUnarchive(_etat: ResultatAction | null): Promise<ResultatAction> {
    "use server";
    // Le refus (article introuvable, mauvais statut, porte qualité) est renvoyé et affiché.
    return unarchiveArticle(articleId);
  }
  async function doRollback(_etat: ResultatAction | null): Promise<ResultatAction> {
    "use server";
    // Le refus (article introuvable, mauvais statut, porte qualité) est renvoyé et affiché.
    return rollbackArticle(articleId);
  }

  return (
    <div className="flex flex-wrap gap-[var(--space-admin-2)]">
      <Link
        href={`/fr/${adminPrefix}/content-gen/publications/${articleId}/edit?ancien=1`}
        className="admin-button-ghost admin-button-xs"
      >
        Éditer
      </Link>
      {status === "published" && tier === "tier_1_indexable" ? (
        <FormulaireAvecRefus action={doDemote}>
          <ConfirmSubmitButton
            confirmMessage="Retirer cet article de Google ? Il restera lisible sur le site."
            className="admin-button-ghost admin-button-xs"
            title="Rendre l'article non indexé (ne plus apparaître sur Google)"
          >
            Retirer de Google
          </ConfirmSubmitButton>
        </FormulaireAvecRefus>
      ) : null}
      {status === "published" ? (
        <FormulaireAvecRefus action={doArchive}>
          <ConfirmSubmitButton
            confirmMessage="Archiver cet article ? Il ne sera plus visible sur le site."
            className="admin-button-ghost admin-button-xs"
          >
            Archiver
          </ConfirmSubmitButton>
        </FormulaireAvecRefus>
      ) : null}
      {status === "archived" ? (
        <FormulaireAvecRefus action={doUnarchive}>
          {/* L'auteur voulait un bouton compact, mais `text-[length:…]` était
              INERTE : `.admin-button` vit hors couche et bat les utilitaires.
              `admin-button-sm` est le modificateur prévu pour ça — lui est
              dans la même couche, donc il s'applique réellement. */}
          <ConfirmSubmitButton
            confirmMessage="Remettre cet article en ligne ? Il sera de nouveau visible par tous."
            className="admin-button admin-button-sm"
          >
            Restaurer
          </ConfirmSubmitButton>
        </FormulaireAvecRefus>
      ) : null}
      {status === "published" ? (
        <FormulaireAvecRefus action={doRollback}>
          <ConfirmSubmitButton
            confirmMessage="Dépublier cet article ? Il repassera en brouillon et quittera le site."
            className="admin-button-ghost admin-button-xs"
            title="Dépublier : repasse l'article en brouillon (retiré du site)"
          >
            Dépublier
          </ConfirmSubmitButton>
        </FormulaireAvecRefus>
      ) : null}
    </div>
  );
}
