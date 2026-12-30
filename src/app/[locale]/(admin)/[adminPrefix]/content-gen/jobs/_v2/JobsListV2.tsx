// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Jobs list V2 — utilise AdminPageShell + AdminPageHeader + AdminCard.
// Filtres status + type + template + secteur + ville + search préservés.
// SP-04 P1 — prev/next pagination buttons.
// Track 2 migration (juin 2026) : table `.admin-table` → <AdminTable>,
// badge statut → <AdminBadge>. Filtres / pagination / KPIs / server actions
// inchangés.

import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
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
import {
  listJobs,
  retryAllFailed,
  deleteFailedJobs,
  countDeletableFailedJobs,
} from "@/server/actions/content-gen/jobs";
// Fix 2026-08-15 (audit e2e, bonus) — classification transitoire/permanent des
// échecs (module pur partagé avec la reprise automatique) : permet de voir d'un
// coup d'œil ce que la reprise relancera seule et ce qui demande une intervention.
import { classifyFailure } from "@/server/content-gen/recovery/failure-classifier";
import { lireFiltresJobs } from "@/server/content-gen/shared/lire-filtres-jobs";
import { FENETRE_ECHECS_RECENTS_JOURS } from "@/server/content-gen/shared/fenetre-echecs-recents";
import { formatDateFr } from "@/lib/format-date-fr";
import {
  estReportAffiche,
  motifAffichable,
  motifCourt,
} from "@/server/content-gen/queue/motif-affichable";
import { listTemplates } from "@/server/actions/content-gen/templates";
import { libelleInstructionIA } from "@/components/admin/content-gen/template-labels";
import {
  CONTENT_TYPE_LABELS_FR,
  JOB_STATUS_LABELS_FR,
  JOB_STATUS_TONE,
  contentTypeLabelFr,
} from "@/server/content-gen/shared/admin-labels";
import {
  SERVICE_SECTOR_LABELS,
  SERVICE_SECTORS,
} from "@/server/content-gen/shared/editorial-mix-rules";
import type {
  ContentGenJobStatus,
  ContentType,
} from "../../../../../../../../prisma/generated/client";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { montantUsd } from "@/lib/montant-usd";

const STATUSES: ReadonlyArray<ContentGenJobStatus> = [
  "queued",
  "running",
  // Journal complet : les étapes intermédiaires et « approuvé » manquaient au
  // filtre, impossible d'isoler un job coincé à l'une de ces étapes.
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
  "needs_review",
  "approved",
  "publishing",
  "published",
  "failed",
  "cancelled",
  // Fix 2026-08-15 (audit e2e, E8) — les quarantaines étaient absentes du
  // filtre : impossible d'isoler à l'écran les jobs bloqués par le LLM-judge
  // ou le fact-check, alors qu'ils exigent une décision humaine (relance ou
  // suppression définitive).
  "quarantined_critical",
  "quarantined_factcheck",
];

// 🔴 LE FILTRE « TYPE » PROPOSAIT 9 VALEURS RECOPIÉES À LA MAIN, alors que la
// liste affichait des jobs `case_study_local`, `what_is_x`, `vs_comparator`,
// `glossary_term`, `calculator_roi`… — 13 types sur 22 étaient infiltrables.
// La liste est désormais DÉRIVÉE du SSOT des libellés (`Record<ContentType,
// string>`, exhaustif par construction : un nouveau type de l'enum Prisma y
// entre à la compilation, et donc ici). Triée par libellé FR pour un menu de
// 22 entrées lisible.
const TYPES: ReadonlyArray<ContentType> = (
  Object.keys(CONTENT_TYPE_LABELS_FR) as ReadonlyArray<ContentType>
)
  .slice()
  .sort((a, b) => contentTypeLabelFr(a).localeCompare(contentTypeLabelFr(b), "fr"));

// Libellés FR + tonalités : centralisés dans `admin-labels.ts` (SSOT, exhaustif
// sur les enums Prisma, testé). On n'affiche plus jamais un slug technique.

interface Props {
  adminPrefix: string;
  searchParams: Record<string, string | undefined>;
}

export async function JobsListV2({
  adminPrefix,
  searchParams: sp,
}: Props): Promise<React.ReactElement> {
  // Lot E2 — toute valeur inconnue de l'adresse est ignorée : la liste s'affiche toujours.
  const { filtres, filtreActif } = lireFiltresJobs(sp);
  // Fix 2026-08-15 (E3) — `deletableCount` alimente la confirmation chiffrée de
  // la suppression définitive (l'admin doit retaper ce nombre exact).
  const [result, templates, deletableCount] = await Promise.all([
    listJobs(filtres),
    listTemplates({ isActive: true }),
    countDeletableFailedJobs(),
  ]);

  const base = `/fr/${adminPrefix}/content-gen/jobs`;
  const filtresSansPage = new URLSearchParams();
  for (const cle of [
    "status",
    "contentType",
    "templateId",
    "serviceSector",
    "anchorVilleSlug",
    "search",
    "dateDebut",
    "dateFin",
    "echecs",
  ]) {
    const v = sp[cle];
    if (typeof v === "string" && v !== "") filtresSansPage.set(cle, v);
  }
  const lienPage1 = filtresSansPage.size > 0 ? `${base}?${filtresSansPage.toString()}` : base;

  async function retryAll(_etat: ResultatAction | null): Promise<ResultatAction> {
    "use server";
    return retryAllFailed();
  }

  // Fix 2026-08-15 (audit e2e, E3) — la suppression exige désormais le nombre
  // exact de jobs (validé côté serveur, rôle super_admin) : un POST accidentel
  // ou une page périmée ne détruit plus rien. NaN → -1, jamais égal au compte.
  async function deleteFailed(
    _etat: ResultatAction | null,
    formData: FormData,
  ): Promise<ResultatAction> {
    "use server";
    const raw = parseInt(String(formData.get("confirmationCount") ?? ""), 10);
    return deleteFailedJobs(Number.isFinite(raw) ? raw : -1);
  }

  type JobRow = (typeof result.rows)[number];

  const columns: ReadonlyArray<AdminTableColumn<JobRow>> = [
    {
      key: "date",
      header: "Date",
      // Un job créé il y a longtemps puis réessayé compte comme échec récent : on montre pourquoi.
      cell: (r) => {
        const cree = formatDateFr(r.createdAt);
        const essai = r.dernierEssaiAt ? formatDateFr(r.dernierEssaiAt) : cree;
        return essai === cree ? (
          cree
        ) : (
          <>
            {cree}
            <span className="admin-meta-small block">Dernier essai : {essai}</span>
          </>
        );
      },
    },
    // Audit UX 2026-08-01 (Défaut 1, P0) — sans titre, impossible de savoir ce
    // qu'on suit sans ouvrir chaque ligne. Le titre porte désormais le lien de
    // détail (le champ Date, lui, redevient du texte simple ci-dessus).
    {
      key: "title",
      header: "Titre",
      cell: (r) => (
        <Link href={`${base}/${r.id}`} className="admin-link">
          {r.title ??
            (r.status === "failed" || r.status === "cancelled"
              ? "Sans titre (génération interrompue)"
              : "Génération en cours…")}
        </Link>
      ),
    },
    {
      key: "type",
      header: "Type",
      cell: (r) => <span title={r.contentType}>{contentTypeLabelFr(r.contentType)}</span>,
    },
    {
      key: "secteur",
      header: "Secteur",
      cell: (r) =>
        r.serviceSector ? (
          <span className="admin-meta-small">{SERVICE_SECTOR_LABELS[r.serviceSector]}</span>
        ) : (
          <span className="admin-meta">—</span>
        ),
    },
    {
      key: "status",
      header: "Statut",
      cell: (r) => (
        <AdminBadge tone={JOB_STATUS_TONE[r.status] ?? "neutral"}>
          {JOB_STATUS_LABELS_FR[r.status] ?? r.status}
        </AdminBadge>
      ),
    },
    { key: "ville", header: "Ville", cell: (r) => r.anchorVilleSlug ?? "—" },
    { key: "score", header: "Score", cell: (r) => r.qualityScore ?? "—" },
    {
      key: "cost",
      header: "Coût",
      cell: (r) => (r.costUsd ? montantUsd(Number(r.costUsd), 4) : "—"),
    },
    {
      key: "duration",
      header: "Durée",
      cell: (r) => (r.durationMs ? `${(r.durationMs / 1000).toFixed(1)} s` : "—"),
    },
    {
      key: "error",
      header: "Erreur",
      // Fix 2026-08-15 (audit e2e, bonus) — cause d'échec classifiée : une panne
      // « passagère » (quota/réseau provider) sera relancée automatiquement par
      // la reprise ; une cause « définitive » (qualité, doublon, config) demande
      // une intervention. Même classifieur que la reprise → l'écran dit
      // exactement ce que le système fera.
      cell: (r) => {
        const message = motifAffichable(r.errorMessage, r.status);
        if (!r.errorMessage || !message) return "—";
        // Un report n'est pas un échec : ni étiquette de cause, ni message brut.
        if (estReportAffiche(r.errorMessage)) return <span>{message}</span>;
        const cause = classifyFailure(r.errorMessage);
        return (
          <span title={r.errorMessage} className="flex items-center gap-[var(--space-admin-2)]">
            <AdminBadge
              tone={
                cause === "transient" ? "info" : cause === "permanent" ? "destructive" : "neutral"
              }
            >
              {cause === "transient"
                ? "Passagère (relance auto)"
                : cause === "permanent"
                  ? "Définitive"
                  : "Indéterminée"}
            </AdminBadge>
            <span>{motifCourt(r.errorMessage, r.status) ?? r.errorMessage.slice(0, 40)}</span>
          </span>
        );
      },
    },
  ];

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        // Audit UX 2026-08-01 — aligné sur le libellé sidebar (admin-nav.ts,
        // route /content-gen/jobs) : « Jobs content-gen » était un intitulé
        // technique divergent de ce que Will lit dans le menu.
        title="Générations en cours"
        description={`${result.total} job${result.total > 1 ? "s" : ""} · page ${result.page}/${result.totalPages}`}
        actions={
          <div className="flex flex-wrap gap-[var(--space-admin-2)]">
            <FormulaireAvecRefus action={retryAll}>
              <ConfirmSubmitButton
                className="admin-button-ghost"
                confirmMessage="Relancer TOUS les jobs en échec ? Chaque relance coûte environ 1,50 $ par contenu (estimation prudente), sous le plafond quotidien. Les échecs de cause permanente resteront en échec."
              >
                Relancer tous les échecs
              </ConfirmSubmitButton>
            </FormulaireAvecRefus>
            {/* Fix 2026-08-15 (audit e2e, E3) — double étape avant suppression :
                un slot de campagne est consommé À VIE, supprimer un job en échec
                perd donc son contenu DÉFINITIVEMENT (il ne sera jamais régénéré).
                L'ancien bouton one-click au libellé anodin a détruit ce risque en
                silence. <details> = confirmation dépliable sans JS client, et
                l'admin doit retaper le nombre exact (revalidé côté serveur,
                rôle super_admin requis). */}
            {deletableCount > 0 ? (
              <details className="admin-bouton-multiligne">
                <summary className="admin-button-ghost admin-button-ghost-danger admin-bouton-multiligne cursor-pointer list-none">
                  Supprimer définitivement {deletableCount} job{deletableCount > 1 ? "s" : ""} en
                  échec/quarantaine…
                </summary>
                <FormulaireAvecRefus
                  action={deleteFailed}
                  className="mt-[var(--space-admin-2)] flex flex-wrap items-end gap-[var(--space-admin-2)]"
                >
                  <div className="admin-field">
                    <label htmlFor="confirmationCount" className="admin-label">
                      Suppression DÉFINITIVE : ces contenus ne seront JAMAIS régénérés (slots de
                      campagne consommés à vie). Tapez {deletableCount} pour confirmer.
                    </label>
                    <input
                      id="confirmationCount"
                      name="confirmationCount"
                      type="number"
                      required
                      min={0}
                      className="admin-input"
                      placeholder={String(deletableCount)}
                    />
                  </div>
                  <button type="submit" className="admin-button-ghost admin-button-ghost-danger">
                    Je confirme la suppression définitive
                  </button>
                </FormulaireAvecRefus>
              </details>
            ) : null}
          </div>
        }
      />

      {filtres.echecsRecents ? (
        <p className="admin-meta mb-[var(--space-admin-3)]">
          Vue : échecs et quarantaines des {FENETRE_ECHECS_RECENTS_JOURS} derniers jours.{" "}
          <Link href={base} className="admin-link">
            Voir toutes les générations
          </Link>
        </p>
      ) : null}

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
                defaultValue={sp["status"] ?? ""}
                className="admin-input"
              >
                <option value="">Tous</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {JOB_STATUS_LABELS_FR[s] ?? s}
                  </option>
                ))}
              </select>
            </div>
            <div className="admin-field">
              <label htmlFor="contentType" className="admin-label">
                Type
              </label>
              <select
                id="contentType"
                name="contentType"
                defaultValue={sp["contentType"] ?? ""}
                className="admin-input"
              >
                <option value="">Tous</option>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {contentTypeLabelFr(t)}
                  </option>
                ))}
              </select>
            </div>
            <div className="admin-field">
              <label htmlFor="dateDebut" className="admin-label">
                Du
              </label>
              <input
                id="dateDebut"
                name="dateDebut"
                type="date"
                defaultValue={sp["dateDebut"] ?? ""}
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="dateFin" className="admin-label">
                Au (inclus)
              </label>
              <input
                id="dateFin"
                name="dateFin"
                type="date"
                defaultValue={sp["dateFin"] ?? ""}
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="templateId" className="admin-label">
                Instruction IA
              </label>
              <select
                id="templateId"
                name="templateId"
                defaultValue={sp["templateId"] ?? ""}
                className="admin-input"
              >
                <option value="">Tous</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {libelleInstructionIA(t.slug, t.name)} (v{t.version})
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
                defaultValue={sp["serviceSector"] ?? ""}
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
            <div className="admin-field">
              <label htmlFor="anchorVilleSlug" className="admin-label">
                Ville (slug)
              </label>
              <input
                id="anchorVilleSlug"
                name="anchorVilleSlug"
                defaultValue={sp["anchorVilleSlug"] ?? ""}
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="search" className="admin-label">
                Recherche (id / ville)
              </label>
              <input
                id="search"
                name="search"
                defaultValue={sp["search"] ?? ""}
                className="admin-input"
              />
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

      <AdminCard variant="compact">
        {result.rows.length === 0 && result.total > 0 ? (
          <AdminEmptyState
            title="Cette page n'existe pas."
            description={`Il y a ${result.total} génération${result.total > 1 ? "s" : ""} sur ${result.totalPages} page${result.totalPages > 1 ? "s" : ""} seulement.`}
            primaryAction={
              <Link href={lienPage1} className="admin-button-secondary">
                Revenir à la page 1
              </Link>
            }
          />
        ) : result.rows.length === 0 ? (
          <AdminEmptyState
            title={
              filtreActif && result.total === 0
                ? "Aucune génération ne correspond à ces filtres."
                : "Aucune génération — lancez-en une depuis le tableau de bord."
            }
          />
        ) : (
          <AdminTable
            columns={columns}
            rows={result.rows}
            getRowId={(r) => r.id}
            caption="Liste des jobs content-gen"
          />
        )}

        {/* Pagination P1 */}
        <AdminPagination
          page={result.page}
          totalPages={result.totalPages}
          baseHref={base}
          preservedParams={{
            status: sp["status"],
            contentType: sp["contentType"],
            templateId: sp["templateId"],
            serviceSector: sp["serviceSector"],
            anchorVilleSlug: sp["anchorVilleSlug"],
            search: sp["search"],
            dateDebut: sp["dateDebut"],
            dateFin: sp["dateFin"],
            echecs: sp["echecs"],
          }}
        />
      </AdminCard>
    </AdminPageShell>
  );
}
