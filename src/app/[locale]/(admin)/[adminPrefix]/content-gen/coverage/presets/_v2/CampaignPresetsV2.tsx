// P1-2 Sprint P5 - Campaign presets list (6 presets D-P5-1).
// Server Component. Falls back to static list when DB empty (before first seed).
// P5.5 — config preview (verticals, types, batchSize, dailyCap) sur chaque card.

import Link from "next/link";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import { contentTypeLabelFr } from "@/server/content-gen/shared/admin-labels";

import {
  FALLBACK_PRESETS,
  type PresetRow,
} from "../../../campaigns/new/_v2/preset-data";

interface Props {
  adminPrefix: string;
  /** Faux : le bouton de lancement n'est pas affiché (l'action garde son propre contrôle). */
  peutLancer: boolean;
}

const SECTOR_SHORT: Record<string, string> = {
  audits: "Audits",
  interventions_formations: "Interventions",
  implementations: "Implémentations",
  un_a_un: "1-à-1",
  sites_web_augmentes: "Web IA",
};

const TYPE_SHORT: Record<string, string> = {
  blog_pillar: "Pilier",
  landing_ville: "Landing ville",
  blog_from_title: "Blog titre",
  blog_from_rss: "Blog RSS",
  blog_from_keywords: "Blog kw",
  qa_derived: "FAQ",
  comparison: "Comparatif",
};

export async function CampaignPresetsV2({
  adminPrefix,
  peutLancer,
}: Props): Promise<React.ReactElement> {
  const base = `/fr/${adminPrefix}/content-gen`;

  let presets: PresetRow[] = FALLBACK_PRESETS;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await (prisma as any).campaignTemplate.findMany({
      where: { isActive: true },
      orderBy: { slug: "asc" as const },
    });
    if (rows.length > 0) {
      presets = rows as PresetRow[];
    }
  } catch {
    // DB not yet seeded or model not yet migrated - use fallback
  }

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Préréglages de campagnes"
        description={`${presets.length} préréglages disponibles. Choisissez-en un pour pré-remplir l'assistant.`}
        actions={
          peutLancer ? (
            <Link href={`${base}/campaigns/new`} className="admin-button">
              Nouvelle campagne libre
            </Link>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-[var(--space-admin-5)] sm:grid-cols-2 lg:grid-cols-3">
        {presets.map((p) => {
          const cfg = p.config ?? {};
          const verticals = (cfg.verticals ?? []).map((v) => SECTOR_SHORT[v] ?? v);
          const types = (cfg.types ?? []).map((t) => TYPE_SHORT[t] ?? contentTypeLabelFr(t));
          return (
            <AdminCard key={p.slug}>
              <h2 className="admin-h2 mb-[var(--space-admin-2)]">{p.name}</h2>
              <p className="admin-meta mb-[var(--space-admin-3)]">{p.description}</p>
              {(verticals.length > 0 || cfg.batchSize) && (
                <ul className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-soft)] space-y-[var(--space-admin-1)]">
                  {verticals.length > 0 && (
                    <li>
                      <span className="font-medium">Verticales :</span>{" "}
                      {verticals.join(", ")}
                    </li>
                  )}
                  {types.length > 0 && (
                    <li>
                      <span className="font-medium">Types :</span>{" "}
                      {types.join(", ")}
                    </li>
                  )}
                  {cfg.batchSize != null && (
                    <li>
                      <span className="font-medium">Lot :</span> {cfg.batchSize} articles
                    </li>
                  )}
                  {cfg.dailyCap != null && (
                    <li>
                      <span className="font-medium">Plafond/jour :</span> {cfg.dailyCap} articles
                    </li>
                  )}
                </ul>
              )}
              {peutLancer ? (
                <Link
                  href={`${base}/campaigns/new?preset=${p.slug}`}
                  className="admin-button-cta"
                >
                  Utiliser ce préréglage
                </Link>
              ) : null}
            </AdminCard>
          );
        })}
      </div>
    </AdminPageShell>
  );
}
