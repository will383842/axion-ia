// Refonte admin mai 2026 — PR 8 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 8).
//
// Image bank Overview V2 — AdminPageShell + AdminPageHeader + AdminStatCard.

import Link from "next/link";
import { CheckCircle2, Gauge, Hourglass, Image as ImageIcon } from "lucide-react";
import { AdminPageShell, AdminPageHeader, AdminCard, AdminStatCard } from "@/components/admin/ui";
import { AdminImageThumb } from "@/components/admin/image-bank/AdminImageThumb";
import { libelleNote } from "@/components/admin/image-bank/note-image";
import { libelleModule } from "@/server/image-bank/taxonomy";

interface ImageRow {
  id: string;
  slug: string;
  module: string | null;
  seoScore: number | null;
  embedCount: number;
  downloadCount: number;
  width: number;
  height: number;
  thumbSrc: string | null;
  lqipDataUri: string | null;
  translations: ReadonlyArray<{ title: string }>;
}

interface Props {
  locale: "fr" | "en";
  adminPrefix: string;
  base: string;
  totalCount: number;
  publishedCount: number;
  pendingReviewCount: number;
  /** Moyenne des images publiées et notées ; `null` si aucune ne l'est. */
  avgSeoScore: number | null;
  recentImages: ReadonlyArray<ImageRow>;
  topEmbedded: ReadonlyArray<ImageRow>;
}

export function OverviewV2({
  locale,
  base,
  totalCount,
  publishedCount,
  pendingReviewCount,
  avgSeoScore,
  recentImages,
  topEmbedded,
}: Props): React.ReactElement {
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Banque d'images — Vue d'ensemble"
        description={`Tableau de bord production · ${new Date().toLocaleDateString(locale, { timeZone: "Europe/Paris" })}`}
        // « Import en masse CSV » retiré le 2026-09-19 avec l'écran vide qu'il
        // ouvrait : un bouton vers « cet écran n'existe pas encore » est une
        // promesse, pas une action.
        actions={
          <Link href={`${base}/upload`} className="admin-button">
            Téléverser
          </Link>
        }
      />

      <section
        aria-label="KPIs image-bank"
        className="mb-[var(--space-admin-6)] grid grid-cols-1 gap-[var(--space-admin-4)] sm:grid-cols-2 lg:grid-cols-4"
      >
        <AdminStatCard
          label="Total des images"
          value={totalCount}
          href={`${base}/library`}
          icon={ImageIcon}
        />
        <AdminStatCard
          label="Publiées"
          value={publishedCount}
          tone="success"
          href={`${base}/library?status=published`}
          icon={CheckCircle2}
        />
        <AdminStatCard
          label="À vérifier"
          value={pendingReviewCount}
          tone={pendingReviewCount > 0 ? "warning" : "default"}
          href={`${base}/quality`}
          icon={Hourglass}
        />
        <AdminStatCard
          label="Score SEO moyen"
          value={avgSeoScore === null ? "Aucune note" : `${avgSeoScore}/100`}
          tone={avgSeoScore === null ? "default" : avgSeoScore >= 80 ? "success" : "warning"}
          icon={Gauge}
        />
      </section>

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Téléversements récents</h2>
        <div className="admin-kpi-grid">
          {recentImages.length === 0 ? (
            <p className="admin-meta col-span-4">
              Aucune image — téléversez la première via le bouton ci-dessus.
            </p>
          ) : (
            recentImages.map((img) => {
              const tr = img.translations[0];
              return (
                <Link
                  key={img.id}
                  href={`${base}/library/${img.id}`}
                  className="admin-card admin-card-inline"
                >
                  <AdminImageThumb
                    src={img.thumbSrc}
                    alt={tr?.title ?? img.slug}
                    width={img.width}
                    height={img.height}
                  />
                  <p className="admin-meta-strong">{tr?.title ?? img.slug}</p>
                  <p className="admin-meta-small">
                    {libelleModule(img.module)} · {libelleNote(img.seoScore, (n) => `score ${n}`)}
                  </p>
                </Link>
              );
            })
          )}
        </div>
      </AdminCard>

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Les plus intégrées</h2>
        <div className="admin-kpi-grid">
          {topEmbedded.length === 0 ? (
            <p className="admin-meta col-span-4">Aucune image publiée pour le moment.</p>
          ) : (
            topEmbedded.map((img) => {
              const tr = img.translations[0];
              return (
                <Link
                  key={img.id}
                  href={`${base}/library/${img.id}`}
                  className="admin-card admin-card-inline"
                >
                  <AdminImageThumb
                    src={img.thumbSrc}
                    alt={tr?.title ?? img.slug}
                    width={img.width}
                    height={img.height}
                  />
                  <p className="admin-meta-strong">{tr?.title ?? img.slug}</p>
                  <p className="admin-meta-small">
                    {img.embedCount} intégrations · {img.downloadCount} téléchargements
                  </p>
                </Link>
              );
            })
          )}
        </div>
      </AdminCard>

      {/* Le bloc « Liens rapides » menait aux trois écrans vides (statistiques,
          sitemap, paramètres), retirés le 2026-09-19 : il n'avait plus rien à
          proposer. */}
    </AdminPageShell>
  );
}
