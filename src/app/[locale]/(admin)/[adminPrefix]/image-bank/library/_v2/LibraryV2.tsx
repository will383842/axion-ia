// Refonte admin mai 2026 — PR 8 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 8).
//
// Image bank Library V2 — AdminPageShell + AdminPageHeader + AdminFilterTabs.

import Link from "next/link";
import {
  AdminPageShell,
  AdminPageHeader,
  AdminCard,
  AdminEmptyState,
  AdminFilterTabs,
  AdminPagination,
} from "@/components/admin/ui";
import { AdminImageThumb } from "@/components/admin/image-bank/AdminImageThumb";
import { libelleNote } from "@/components/admin/image-bank/note-image";
import { libelleModule } from "@/server/image-bank/taxonomy";
import type { TranchePage } from "@/server/image-bank/utils/pagination-bibliotheque";

interface ImageRow {
  id: string;
  slug: string;
  module: string | null;
  seoScore: number | null;
  publishedAt: Date | null;
  width: number;
  height: number;
  thumbSrc: string | null;
  lqipDataUri: string | null;
  translations: ReadonlyArray<{ title: string }>;
}

interface Props {
  base: string;
  status: string | undefined;
  module: string | undefined;
  /** Nombre d'images du filtre courant, toutes pages confondues. */
  total: number;
  tranche: TranchePage;
  images: ReadonlyArray<ImageRow>;
}

export function LibraryV2({
  base,
  status,
  module,
  total,
  tranche,
  images,
}: Props): React.ReactElement {
  // Les onglets repartent de la page 1 (aucun `page` dans le lien) et gardent le module.
  const lienOnglet = (valeur?: string) => {
    const params = new URLSearchParams();
    if (valeur) params.set("status", valeur);
    if (module) params.set("module", module);
    const requete = params.toString();
    return requete ? `${base}/library?${requete}` : `${base}/library`;
  };

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Bibliothèque"
        description={
          total === 0
            ? "0 image"
            : `${tranche.debut} à ${tranche.fin} sur ${total} image${total > 1 ? "s" : ""}`
        }
        actions={
          <Link href={`${base}/upload`} className="admin-button">
            + Téléverser
          </Link>
        }
      />

      <AdminFilterTabs
        className="mb-[var(--space-admin-5)]"
        current={status ?? "all"}
        options={[
          { value: "all", label: "Tous", href: lienOnglet() },
          { value: "published", label: "Publiés", href: lienOnglet("published") },
          { value: "draft", label: "Brouillons", href: lienOnglet("draft") },
        ]}
      />

      {images.length === 0 ? (
        <AdminEmptyState
          title="Aucune image"
          description="Aucune image dans la bibliothèque pour ces critères."
          primaryAction={
            <Link href={`${base}/upload`} className="admin-button">
              Téléverser la première image
            </Link>
          }
        />
      ) : (
        <AdminCard variant="compact">
          <ul className="admin-kpi-grid">
            {images.map((img) => {
              const tr = img.translations[0];
              return (
                <li key={img.id}>
                  <Link href={`${base}/library/${img.id}`} className="admin-card admin-card-inline">
                    <AdminImageThumb
                      src={img.thumbSrc}
                      alt={tr?.title ?? img.slug}
                      width={img.width}
                      height={img.height}
                    />
                    <p className="admin-meta-strong">{tr?.title ?? img.slug}</p>
                    <p className="admin-meta-small">
                      {libelleModule(img.module)} · {libelleNote(img.seoScore, (n) => `score ${n}`)}{" "}
                      · {img.publishedAt ? "publié" : "brouillon"}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </AdminCard>
      )}

      <AdminPagination
        page={tranche.page}
        totalPages={tranche.totalPages}
        baseHref={`${base}/library`}
        preservedParams={{ status, module }}
      />
    </AdminPageShell>
  );
}
