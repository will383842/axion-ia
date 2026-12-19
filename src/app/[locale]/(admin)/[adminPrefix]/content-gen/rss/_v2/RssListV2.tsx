// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
// Sprint v7 post-audit FIX (F2) — migration UI legacy `rss.ts` (ContentGenConfig
// JSON, keyed by URL) → `rss-sources.ts` (Prisma `rss_sources`, keyed by id).
// Voir audit A22 frontend-backend-wiring.
//
// RSS list V2 — AdminPageShell + AdminPageHeader + AdminCard.
// Server Actions toggleRssSourceInDb + removeRssSourceFromDb (Prisma-backed).
// Track 2 migration (juin 2026) : table `.admin-table` → <AdminTable>,
// statut Actif → <AdminBadge>.

import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { FormulaireAction } from "@/components/admin/content-gen/FormulaireAction";
import Link from "next/link";
import {
  AdminPageShell,
  AdminPageHeader,
  AdminTable,
  AdminBadge,
  AdminEmptyState,
  AdminEtatBooleen,
} from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import {
  listRssSourcesFromDb,
  removeRssSourceFromDb,
  toggleRssSourceInDb,
} from "@/server/actions/content-gen/rss-sources";
import { refusDeSaisie } from "@/server/actions/content-gen/_refus-saisie";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";

type RssSourceRow = Awaited<ReturnType<typeof listRssSourcesFromDb>>[number];

interface Props {
  adminPrefix: string;
}

export async function RssListV2({ adminPrefix }: Props): Promise<React.ReactElement> {
  const sources = await listRssSourcesFromDb();

  async function doToggle(formData: FormData): Promise<ResultatAction> {
    "use server";
    const id = String(formData.get("id") ?? "");
    const enabled = formData.get("enabled") === "true";
    // Refus RENVOYÉ : Next masque le texte d'une erreur levée par une action.
    try {
      await toggleRssSourceInDb(id, enabled);
    } catch (e) {
      return { ok: false, message: refusDeSaisie(e) };
    }
    return { ok: true };
  }

  async function doRemove(formData: FormData) {
    "use server";
    return removeRssSourceFromDb(String(formData.get("id") ?? ""));
  }

  const columns: ReadonlyArray<AdminTableColumn<RssSourceRow>> = [
    { key: "name", header: "Nom", cell: (s) => s.name },
    {
      key: "url",
      header: "URL",
      cell: (s) => (
        <a href={s.url} target="_blank" rel="noopener" className="admin-link">
          <code>{s.url.slice(0, 60)}</code>
        </a>
      ),
    },
    { key: "tags", header: "Tags", cell: (s) => s.tags.join(", ") },
    { key: "poll", header: "Poll (min)", cell: (s) => s.pollIntervalMin },
    {
      key: "autoPublish",
      header: "Auto-pub",
      cell: (s) => (
        <AdminEtatBooleen
          actif={s.autoPublish}
          libelles={{ vrai: "Publication automatique", faux: "Publication manuelle" }}
        />
      ),
    },
    {
      key: "enabled",
      header: "Actif",
      cell: (s) => (
        <AdminBadge tone={s.enabled ? "success" : "neutral"}>
          {s.enabled ? "Activée" : "Désactivée"}
        </AdminBadge>
      ),
    },
  ];

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Sources RSS"
        // « toutes les heures » contredisait la colonne « Poll (min) » juste
        // en dessous : chaque source porte son propre intervalle (60 à 180 min).
        description={`${sources.length} source${sources.length > 1 ? "s" : ""} · les sources sont relues automatiquement, selon l'intervalle de chaque source. L'auto-publication des news est pilotée par un interrupteur unique (Réglages › Règles de publication) : la case « auto-pub » par source n'a plus d'effet.`}
        actions={
          <div className="flex gap-[var(--space-admin-2)]">
            <Link href={`/fr/${adminPrefix}/content-gen/rss/import`} className="admin-button-ghost">
              Import en masse
            </Link>
            <Link href={`/fr/${adminPrefix}/content-gen/rss/new`} className="admin-button">
              + Ajouter source
            </Link>
          </div>
        }
      />

      {sources.length === 0 ? (
        <AdminEmptyState title="Aucune source RSS configurée." />
      ) : (
        <AdminTable
          columns={columns}
          rows={sources}
          getRowId={(s) => s.id}
          caption="Liste des sources RSS"
          rowAction={(s) => (
            <div className="flex gap-[var(--space-admin-2)]">
              <FormulaireAction action={doToggle}>
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="enabled" value={(!s.enabled).toString()} />
                <button type="submit" className="admin-button-ghost admin-button-xs">
                  {s.enabled ? "Désactiver" : "Activer"}
                </button>
              </FormulaireAction>
              <Link
                href={`/fr/${adminPrefix}/content-gen/rss/${s.id}`}
                className="admin-button-ghost admin-button-xs"
              >
                Éditer
              </Link>
              <FormulaireAction action={doRemove}>
                <input type="hidden" name="id" value={s.id} />
                <ConfirmSubmitButton
                  className="admin-button-ghost admin-button-ghost-danger"
                  confirmMessage={`Retirer la source « ${s.name} » ? Cette action est irréversible.`}
                >
                  Retirer
                </ConfirmSubmitButton>
              </FormulaireAction>
            </div>
          )}
        />
      )}
    </AdminPageShell>
  );
}
