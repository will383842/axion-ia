// Page équité contenu villes — matrice ville × type de contenu × nombre de jobs.
// Permet de détecter les déséquilibres géographiques ou par type dans les campagnes.

import {
  AdminPageShell,
  AdminPageHeader,
  AdminCard,
  AdminStatCard,
  AdminBadge,
} from "@/components/admin/ui";
import { VillesTabsNav } from "@/components/admin/content-gen/VillesTabsNav";
import {
  getCityContentEquityMatrix,
  getContentTypeEquitySummary,
  type CityEquityRow,
} from "@/server/actions/content-gen/city-equity";
import { MapPin, AlertTriangle, BarChart3, FileText } from "lucide-react";
import { PALIER_LABELS } from "@/server/content-gen/cities/population-tiers";
import { CONTENT_TYPE_LABELS_FR } from "@/server/content-gen/shared/admin-labels";

// Quatrième copie des mêmes bornes ; elle était juste, deux autres non.
const TIER_LABELS: Record<number, string> = {
  1: `Tier 1 ${PALIER_LABELS[1]}`,
  2: `Tier 2 ${PALIER_LABELS[2]}`,
  3: `Tier 3 ${PALIER_LABELS[3]}`,
  4: `Tier 4 ${PALIER_LABELS[4]}`,
};

// 🔴 CETTE TABLE NE COUVRAIT QUE NEUF TYPES sur les vingt que produit
// l'assistant de campagne : `pain_point_solution`, `faq_geo`,
// `long_tail_keyword`, `calculator_roi`… sortaient bruts dans la colonne
// « Type ». La table exhaustive existe et est testée.
const CONTENT_TYPE_LABELS: Record<string, string> = CONTENT_TYPE_LABELS_FR;

function cellTone(count: number): string {
  if (count === 0)
    return "bg-[color:var(--color-admin-destructive-soft)] text-[color:var(--color-admin-destructive-fg)] font-semibold";
  if (count === 1)
    return "bg-[color:var(--color-admin-warning-soft)] text-[color:var(--color-admin-warning-fg)]";
  return "bg-[color:var(--color-admin-success-soft)] text-[color:var(--color-admin-success-fg)]";
}

function EquityRow({
  row,
  contentTypes,
}: {
  row: CityEquityRow;
  contentTypes: ReadonlyArray<string>;
}) {
  return (
    <tr className="border-b border-[color:var(--color-admin-border)] last:border-0 hover:bg-[color:var(--color-admin-surface-hover)]">
      <td className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] font-medium whitespace-nowrap">
        <span>{row.cityName}</span>
        <span className="ml-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-soft)]">
          {TIER_LABELS[row.tier] ?? `Tier ${row.tier}`}
        </span>
      </td>
      {contentTypes.map((type) => {
        const count = row.byType[type] ?? 0;
        return (
          <td
            key={type}
            className={`px-[var(--space-admin-2)] py-[var(--space-admin-2)] text-center text-[length:var(--text-admin-sm)] ${cellTone(count)}`}
          >
            {count}
          </td>
        );
      })}
      <td className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-center text-[length:var(--text-admin-sm)] font-semibold">
        {row.total}
      </td>
      <td className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-center">
        {row.hasGap ? (
          <AdminBadge tone="destructive">Gap</AdminBadge>
        ) : (
          <AdminBadge tone="success">OK</AdminBadge>
        )}
      </td>
    </tr>
  );
}

interface Props {
  adminPrefix: string;
  campaignId?: string;
  tier?: number;
}

export async function CityEquityV2({ adminPrefix, campaignId, tier }: Props) {
  const [matrix, typeSummary] = await Promise.all([
    getCityContentEquityMatrix({
      ...(campaignId !== undefined ? { campaignId } : {}),
      ...(tier !== undefined ? { tier } : {}),
    }),
    getContentTypeEquitySummary(campaignId),
  ]);

  const { rows, contentTypes, totalByType, avgPerCity, gapCitiesCount } = matrix;

  // Grouper les lignes par tier pour affichage
  const tierGroups = new Map<number, CityEquityRow[]>();
  for (const row of rows) {
    if (!tierGroups.has(row.tier)) tierGroups.set(row.tier, []);
    tierGroups.get(row.tier)!.push(row);
  }
  const sortedTiers = [...tierGroups.keys()].sort();

  if (rows.length === 0) {
    return (
      <AdminPageShell>
        <AdminPageHeader
          title="Équité contenu — Villes"
          description="Aucun contenu géolocalisé trouvé. Lancez une campagne de type « ville »."
        />
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Équité contenu — Villes"
        description="Matrice ville × type de contenu. Rouge = 0 contenu généré pour ce type."
      />
      <VillesTabsNav adminPrefix={adminPrefix} current="types" />

      {/* KPIs */}
      <div className="mb-[var(--space-admin-6)] grid grid-cols-2 gap-[var(--space-admin-4)] sm:grid-cols-4">
        <AdminStatCard label="Villes couvertes" value={String(rows.length)} icon={MapPin} />
        <AdminStatCard
          label="Villes avec gap"
          value={String(gapCitiesCount)}
          tone={gapCitiesCount > 0 ? "warning" : "default"}
          icon={AlertTriangle}
        />
        <AdminStatCard label="Moy. contenus/ville" value={avgPerCity.toFixed(1)} icon={BarChart3} />
        <AdminStatCard
          label="Types de contenus"
          value={String(contentTypes.length)}
          icon={FileText}
        />
      </div>

      {/* Résumé par type */}
      <AdminCard className="mb-[var(--space-admin-6)]">
        <h2 className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-base)] font-semibold">
          Résumé par type de contenu
        </h2>
        <div
          className="admin-table-wrapper"
          tabIndex={0}
          role="region"
          aria-label="Résumé par type de contenu"
        >
          <table className="admin-table">
            <thead>
              <tr className="border-b border-[color:var(--color-admin-border)] text-left">
                <th className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] font-medium">
                  Type
                </th>
                <th className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-right font-medium">
                  Total jobs
                </th>
                <th className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-right font-medium">
                  Villes couvertes
                </th>
                <th className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-right font-medium">
                  Villes manquantes
                </th>
                <th className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-right font-medium">
                  Min/Moy/Max
                </th>
              </tr>
            </thead>
            <tbody>
              {typeSummary.map((s) => (
                <tr
                  key={s.contentType}
                  className="border-b border-[color:var(--color-admin-border)] last:border-0"
                >
                  <td className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] font-medium">
                    {CONTENT_TYPE_LABELS[s.contentType] ?? s.contentType}
                  </td>
                  <td className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-right">
                    {s.totalJobs}
                  </td>
                  <td className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-right text-[color:var(--color-admin-success-fg)]">
                    {s.citiesWithType}
                  </td>
                  <td
                    className={`px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-right ${s.citiesWithoutType > 0 ? "font-semibold text-[color:var(--color-admin-destructive-fg)]" : "text-[color:var(--color-admin-fg-soft)]"}`}
                  >
                    {s.citiesWithoutType}
                  </td>
                  <td className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-right text-[color:var(--color-admin-fg-soft)]">
                    {s.minPerCity} / {s.avgPerCity.toFixed(1)} / {s.maxPerCity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminCard>

      {/* Matrice détaillée par tier */}
      {sortedTiers.map((tierNum) => {
        const tierRows = tierGroups.get(tierNum) ?? [];
        return (
          <AdminCard key={tierNum} className="mb-[var(--space-admin-4)]">
            <h2 className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-base)] font-semibold">
              {TIER_LABELS[tierNum] ?? `Tier ${tierNum}`}
            </h2>
            <div
              className="admin-table-wrapper"
              tabIndex={0}
              role="region"
              aria-label={`Villes du palier ${tierNum}`}
            >
              <table className="admin-table">
                <thead>
                  <tr className="border-b border-[color:var(--color-admin-border)] text-left">
                    <th className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] font-medium whitespace-nowrap">
                      Ville
                    </th>
                    {contentTypes.map((type) => (
                      <th
                        key={type}
                        className="px-[var(--space-admin-2)] py-[var(--space-admin-2)] text-center text-[length:var(--text-admin-xs)] font-medium whitespace-nowrap"
                        title={CONTENT_TYPE_LABELS[type] ?? type}
                      >
                        {CONTENT_TYPE_LABELS[type]?.split(" ").slice(-1)[0] ?? type}
                      </th>
                    ))}
                    <th className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-center font-medium">
                      Total
                    </th>
                    <th className="px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-center font-medium">
                      Statut
                    </th>
                  </tr>
                  <tr className="border-b border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface-alt)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-soft)]">
                    <td className="px-[var(--space-admin-3)] py-[var(--space-admin-1)] italic">
                      Total tier
                    </td>
                    {contentTypes.map((type) => (
                      <td
                        key={type}
                        className="px-[var(--space-admin-2)] py-[var(--space-admin-1)] text-center font-medium"
                      >
                        {tierRows.reduce((s, r) => s + (r.byType[type] ?? 0), 0)}
                      </td>
                    ))}
                    <td className="px-[var(--space-admin-3)] py-[var(--space-admin-1)] text-center font-semibold">
                      {tierRows.reduce((s, r) => s + r.total, 0)}
                    </td>
                    <td />
                  </tr>
                </thead>
                <tbody>
                  {tierRows.map((row) => (
                    <EquityRow key={row.citySlug} row={row} contentTypes={contentTypes} />
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[color:var(--color-admin-border)] text-[length:var(--text-admin-xs)] font-semibold text-[color:var(--color-admin-fg-soft)]">
                    <td className="px-[var(--space-admin-3)] py-[var(--space-admin-1)]">
                      Total global
                    </td>
                    {contentTypes.map((type) => (
                      <td
                        key={type}
                        className="px-[var(--space-admin-2)] py-[var(--space-admin-1)] text-center"
                      >
                        {totalByType[type] ?? 0}
                      </td>
                    ))}
                    <td className="px-[var(--space-admin-3)] py-[var(--space-admin-1)] text-center">
                      {rows.reduce((s, r) => s + r.total, 0)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </AdminCard>
        );
      })}
    </AdminPageShell>
  );
}
