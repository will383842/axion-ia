// Refonte admin mai 2026 — PR 7. P0-1 Sprint P5 — pause/resume icons lucide.
// Archivage liste (2026-07-01) — vue par défaut = campagnes ACTIVES (les
// terminées/annulées sont masquées, retrouvables via l'onglet « Archivées ») +
// pagination 25/page pour la scalabilité.

import { FormulaireAction } from "@/components/admin/content-gen/FormulaireAction";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import Link from "next/link";
import { redirect } from "next/navigation";
import { lienConsole } from "@/features/console-contenus/liens";
import { Pause, Play, PlayCircle, Archive, ArchiveRestore, Trash2 } from "lucide-react";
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
  listCampaigns,
  pauseCampaign,
  resumeCampaign,
  launchCampaign,
  archiveCampaign,
  unarchiveCampaign,
  deleteCampaignPermanently,
} from "@/server/actions/content-gen/coverage";
import {
  parseCampaignListView,
  type CampaignListView,
} from "@/server/actions/content-gen/coverage-status-groups";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { formatDateFrShort } from "@/lib/format-date-fr";
import {
  SERVICE_SECTOR_LABELS,
  SERVICE_SECTORS,
} from "@/server/content-gen/shared/editorial-mix-rules";
import type {
  CoverageStatus,
  ServiceSector,
} from "../../../../../../../../prisma/generated/client";
import { perimetreCampagneAvecVillesLabelFr } from "@/server/content-gen/shared/campaign-labels";
import { montantUsd } from "@/lib/montant-usd";

const STATUS_LABELS_FR: Record<string, string> = {
  draft: "Brouillon",
  scheduled: "Programmée",
  queued: "En file",
  running: "En cours",
  paused: "En pause",
  completed: "Terminée",
  failed: "Échouée",
  cancelled: "Annulée",
};

const STATUSES: ReadonlyArray<CoverageStatus> = [
  "draft",
  "scheduled",
  "queued",
  "running",
  "paused",
  "completed",
  "failed",
  "cancelled",
];

// Onglets de vue — distinguent clairement en cours/pause vs terminées vs archivées.
const VIEW_LABEL: Record<CampaignListView, string> = {
  active: "Actives",
  // 2026-09-02 — l'onglet exclut les campagnes archivées (statut et archivage
  // sont orthogonaux) : « 0 campagne » à côté de 3 « En pause » archivées
  // se lisait comme un compteur faux. Le libellé porte désormais la règle.
  paused: "En pause (non archivées)",
  terminated: "Terminées",
  archived: "Archivées",
  all: "Toutes",
};

const VIEW_TABS: ReadonlyArray<CampaignListView> = [
  "active",
  "paused",
  "terminated",
  "archived",
  "all",
];

interface Props {
  adminPrefix: string;
  searchParams: Record<string, string | undefined>;
}

async function pauseRow(id: string) {
  "use server";
  try {
    return await pauseCampaign(id);
  } catch (e) {
    return { ok: false as const, message: traduireErreurAction(e) };
  }
}

// Dépense à confirmer : le récapitulatif montre les montants et la case à cocher.
function versConfirmation(adminPrefix: string, id: string): never {
  redirect(lienConsole(adminPrefix, "campagnes", { lancer: id }, "lancer"));
}

async function resumeRow(adminPrefix: string, id: string) {
  "use server";
  // Appel direct de l'action gardée : le contrôle d'accès reste visible dans ce corps.
  const r = await resumeCampaign(id).catch((e: unknown) => ({
    ok: false as const,
    message: traduireErreurAction(e),
  }));
  if ("confirmation" in r && r.confirmation) versConfirmation(adminPrefix, id);
  return r;
}

// Onglet ou filtre « En pause » : la ligne disparaît dès la reprise, et son message avec elle. Il
// passe alors par l'adresse (deux nombres seulement, jamais un texte libre).
async function resumeRowDepuisPause(retour: string, adminPrefix: string, id: string) {
  "use server";
  // Appel direct de l'action gardée : le contrôle d'accès reste visible dans ce corps.
  const r = await resumeCampaign(id).catch((e: unknown) => ({
    ok: false as const,
    message: traduireErreurAction(e),
  }));
  if ("confirmation" in r && r.confirmation) versConfirmation(adminPrefix, id);
  const rythmes = r.ok ? /à (\d+) articles par jour au lieu de (\d+)/.exec(r.message ?? "") : null;
  if (rythmes) {
    const lien = retour.includes("?") ? "&" : "?";
    redirect(`${retour}${lien}reprise=${rythmes[1]}-${rythmes[2]}`);
  }
  return r;
}

async function launchRow(adminPrefix: string, id: string, statutAffiche: "draft" | "scheduled") {
  "use server";
  const r = await launchCampaign(id, statutAffiche).catch((e: unknown) => ({
    ok: false as const,
    message: traduireErreurAction(e),
  }));
  if ("confirmation" in r && r.confirmation) versConfirmation(adminPrefix, id);
  return r;
}

async function archiveRow(id: string) {
  "use server";
  try {
    await archiveCampaign(id);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, message: traduireErreurAction(e) };
  }
}

async function unarchiveRow(id: string) {
  "use server";
  try {
    await unarchiveCampaign(id);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, message: traduireErreurAction(e) };
  }
}

async function deleteRow(id: string) {
  "use server";
  try {
    return await deleteCampaignPermanently(id);
  } catch (e) {
    return { ok: false as const, message: traduireErreurAction(e) };
  }
}

/**
 * Lecture des filtres de l'adresse : une valeur inconnue (statut, secteur, page)
 * est IGNORÉE (la liste s'affiche sans ce filtre) au lieu de faire échouer
 * la validation côté serveur.
 */
export function lireFiltresCoverage(sp: Record<string, string | undefined>): {
  readonly status: CoverageStatus | undefined;
  readonly sector: ServiceSector | undefined;
  readonly page: number;
} {
  const status = STATUSES.find((s) => s === sp["status"]);
  const sector = SERVICE_SECTORS.find((s) => s === sp["serviceSector"]);
  const brute = sp["page"] ?? "";
  const page = /^\d{1,5}$/.test(brute) && Number(brute) >= 1 ? Number(brute) : 1;
  return { status, sector, page };
}

export async function CoverageListV2({
  adminPrefix,
  searchParams: sp,
}: Props): Promise<React.ReactElement> {
  const { status, sector, page: requestedPage } = lireFiltresCoverage(sp);
  const view = parseCampaignListView(sp["view"]);
  const { rows, total, page, pageSize } = await listCampaigns({
    view,
    ...(status ? { status } : {}),
    ...(sector ? { serviceSector: sector } : {}),
    page: requestedPage,
  });
  const base = `/fr/${adminPrefix}/content-gen/coverage`;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const reprise = /^(\d{1,4})-(\d{1,4})$/.exec(sp["reprise"] ?? "");

  // Construit une URL de la liste en préservant les filtres courants. Les
  // valeurs par défaut (view=active, page=1) sont omises → URL propre.
  const buildUrl = (overrides: Record<string, string | number | undefined>): string => {
    const merged: Record<string, string | number | undefined> = {
      view,
      ...(status ? { status } : {}),
      ...(sector ? { serviceSector: sector } : {}),
      page,
      ...overrides,
    };
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(merged)) {
      if (v === undefined || v === "") continue;
      if (k === "view" && v === "active") continue;
      if (k === "page" && (v === 1 || v === "1")) continue;
      params.set(k, String(v));
    }
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const retourReprise = buildUrl({});

  type CampaignRow = (typeof rows)[number];
  const columns: ReadonlyArray<AdminTableColumn<CampaignRow>> = [
    {
      key: "name",
      header: "Nom",
      cell: (r) => (
        <Link href={`${base}/${r.id}`} className="admin-link">
          {r.name}
        </Link>
      ),
    },
    {
      key: "sector",
      header: "Secteur",
      cell: (r) =>
        r.serviceSector ? (
          <AdminBadge tone="info">{SERVICE_SECTOR_LABELS[r.serviceSector]}</AdminBadge>
        ) : (
          <span className="admin-meta">—</span>
        ),
    },
    { key: "scope", header: "Périmètre", cell: (r) => perimetreCampagneAvecVillesLabelFr(r) },
    { key: "target", header: "Cible", cell: (r) => r.totalTargetCount },
    { key: "status", header: "Statut", cell: (r) => STATUS_LABELS_FR[r.status] ?? r.status },
    {
      key: "counts",
      header: "Gén/Pub/Éch",
      cell: (r) => `${r.generatedCount} / ${r.publishedCount} / ${r.failedCount}`,
    },
    {
      key: "cost",
      header: "Coût est.",
      cell: (r) => (r.estimatedCostUsd ? montantUsd(Number(r.estimatedCostUsd)) : "—"),
    },
    {
      key: "createdAt",
      header: "Créée",
      cell: (r) => formatDateFrShort(r.createdAt),
    },
  ];

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Campagnes de couverture"
        description={`${total} campagne${total > 1 ? "s" : ""} · ${VIEW_LABEL[view]}${sector ? ` · secteur ${SERVICE_SECTOR_LABELS[sector]}` : ""}${status ? ` · ${STATUS_LABELS_FR[status] ?? status}` : ""}`}
        actions={
          <Link href={`${base}/new`} className="admin-button-cta">
            + Nouvelle campagne
          </Link>
        }
      />

      {/* Onglets de vue — Actives (défaut) masque les terminées/annulées. */}
      <div
        className="mb-[var(--space-admin-4)] flex flex-wrap items-center gap-[var(--space-admin-2)]"
        role="tablist"
        aria-label="Filtrer par état"
      >
        {VIEW_TABS.map((v) => (
          <Link
            key={v}
            href={buildUrl({ view: v, page: 1 })}
            role="tab"
            aria-selected={view === v}
            className={view === v ? "admin-button" : "admin-button-ghost"}
          >
            {VIEW_LABEL[v]}
          </Link>
        ))}
      </div>

      <AdminCard className="mb-[var(--space-admin-5)]">
        <form className="admin-filters">
          {/* Préserve la vue courante lors d'un filtrage. */}
          <input type="hidden" name="view" value={view} />
          <div className="admin-filters-grid">
            <div className="admin-field">
              <label htmlFor="status" className="admin-label">
                Statut (exact)
              </label>
              <select id="status" name="status" defaultValue={status ?? ""} className="admin-input">
                <option value="">Tous</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS_FR[s] ?? s}
                  </option>
                ))}
              </select>
            </div>
            <div className="admin-field">
              <label htmlFor="serviceSector" className="admin-label">
                Secteur
              </label>
              <select
                id="serviceSector"
                name="serviceSector"
                defaultValue={sector ?? ""}
                className="admin-input"
              >
                <option value="">Tous</option>
                {SERVICE_SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {SERVICE_SECTOR_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="admin-filters-actions">
            <button type="submit" className="admin-button-secondary">
              Filtrer
            </button>
            <Link href={base} className="admin-button-ghost">
              Réinitialiser
            </Link>
          </div>
        </form>
      </AdminCard>

      {reprise ? (
        <p role="status" className="admin-meta-small">
          Reprise à {reprise[1]} articles par jour au lieu de {reprise[2]}, pour tenir dans le
          plafond commun.
        </p>
      ) : null}

      {rows.length === 0 && total > 0 ? (
        <AdminEmptyState
          title="Cette page n'existe pas."
          description={`Il y a ${total} campagne${total > 1 ? "s" : ""} sur ${totalPages} page${totalPages > 1 ? "s" : ""} seulement.`}
          primaryAction={
            <Link href={buildUrl({ page: 1 })} className="admin-button-secondary">
              Revenir à la page 1
            </Link>
          }
        />
      ) : rows.length === 0 ? (
        <AdminEmptyState
          title={
            view === "archived"
              ? "Aucune campagne archivée."
              : view === "paused"
                ? "Aucune campagne en pause."
                : view === "terminated"
                  ? "Aucune campagne terminée."
                  : view === "all"
                    ? "Aucune campagne. Créez-en une."
                    : "Aucune campagne active. Créez-en une ou consultez les archivées."
          }
        />
      ) : (
        <>
          <AdminTable
            columns={columns}
            rows={rows}
            getRowId={(r) => r.id}
            caption="Liste des campagnes de couverture"
            // Le libellé caché « Actions » reste dans le cadre qui défile (mobile).
            className="relative"
            rowAction={(r) => (
              <div className="flex items-center gap-[var(--space-admin-2)]">
                {r.archivedAt ? (
                  <>
                    {/* Campagne archivée → réactiver (désarchiver) ou supprimer. */}
                    <FormulaireAction action={unarchiveRow.bind(null, r.id)} className="inline">
                      <button
                        type="submit"
                        title="Réactiver (désarchiver)"
                        aria-label="Réactiver cette campagne"
                        className="admin-button-ghost"
                      >
                        <ArchiveRestore size={16} />
                      </button>
                    </FormulaireAction>
                    <FormulaireAction action={deleteRow.bind(null, r.id)} className="inline">
                      <ConfirmSubmitButton
                        confirmMessage={`Supprimer DÉFINITIVEMENT la campagne « ${r.name} » ? Cette action est irréversible (la campagne ne pourra plus être réactivée). Ses jobs et articles publiés sont conservés.`}
                        title="Supprimer définitivement"
                        ariaLabel="Supprimer définitivement cette campagne"
                        className="admin-button-ghost admin-button-ghost-danger"
                      >
                        <Trash2 size={16} />
                      </ConfirmSubmitButton>
                    </FormulaireAction>
                  </>
                ) : (
                  <>
                    {r.status === "running" ? (
                      <FormulaireAction action={pauseRow.bind(null, r.id)} className="inline">
                        <button
                          type="submit"
                          title="Mettre en pause"
                          aria-label="Mettre en pause cette campagne"
                          className="admin-button-ghost"
                        >
                          <Pause size={16} />
                        </button>
                      </FormulaireAction>
                    ) : r.status === "paused" ? (
                      <FormulaireAction
                        action={
                          view === "paused" || status === "paused"
                            ? resumeRowDepuisPause.bind(null, retourReprise, adminPrefix, r.id)
                            : resumeRow.bind(null, adminPrefix, r.id)
                        }
                        afficherMessageRetour
                        className="inline"
                      >
                        <button
                          type="submit"
                          title="Reprendre"
                          aria-label="Reprendre cette campagne"
                          className="admin-button-ghost"
                        >
                          <Play size={16} />
                        </button>
                      </FormulaireAction>
                    ) : r.status === "draft" ? (
                      <FormulaireAction
                        action={launchRow.bind(null, adminPrefix, r.id, "draft")}
                        className="inline"
                      >
                        <button
                          type="submit"
                          title="Lancer la campagne"
                          aria-label="Lancer cette campagne"
                          className="admin-button-ghost"
                        >
                          <PlayCircle size={16} />
                        </button>
                      </FormulaireAction>
                    ) : r.status === "scheduled" ? (
                      <FormulaireAction
                        action={launchRow.bind(null, adminPrefix, r.id, "scheduled")}
                        className="inline"
                      >
                        <ConfirmSubmitButton
                          confirmMessage={`Démarrer « ${r.name} » maintenant, sans attendre sa date de début ?`}
                          title="Démarrer maintenant, sans attendre la date de début"
                          ariaLabel="Démarrer cette campagne maintenant"
                          className="admin-button-ghost"
                        >
                          <PlayCircle size={16} /> Démarrer maintenant
                        </ConfirmSubmitButton>
                      </FormulaireAction>
                    ) : null}
                    {/* Archiver : masque la campagne de la vue par défaut (réversible). */}
                    <FormulaireAction action={archiveRow.bind(null, r.id)} className="inline">
                      <button
                        type="submit"
                        title="Archiver (masquer, réversible)"
                        aria-label="Archiver cette campagne"
                        className="admin-button-ghost"
                      >
                        <Archive size={16} />
                      </button>
                    </FormulaireAction>
                    <FormulaireAction action={deleteRow.bind(null, r.id)} className="inline">
                      <ConfirmSubmitButton
                        confirmMessage={`Supprimer DÉFINITIVEMENT la campagne « ${r.name} » ? Cette action est irréversible (la campagne ne pourra plus être réactivée). Ses jobs et articles publiés sont conservés. Pour la masquer temporairement, préférez « Archiver ».`}
                        title="Supprimer définitivement"
                        ariaLabel="Supprimer définitivement cette campagne"
                        className="admin-button-ghost admin-button-ghost-danger"
                      >
                        <Trash2 size={16} />
                      </ConfirmSubmitButton>
                    </FormulaireAction>
                  </>
                )}
              </div>
            )}
          />

          <AdminPagination
            page={page}
            totalPages={totalPages}
            baseHref={base}
            preservedParams={{
              view: view === "active" ? undefined : view,
              status,
              serviceSector: sector,
            }}
          />
        </>
      )}
    </AdminPageShell>
  );
}
