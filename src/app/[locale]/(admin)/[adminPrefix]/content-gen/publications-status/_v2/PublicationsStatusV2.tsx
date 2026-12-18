// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Publications-status kanban V2 — AdminPageShell + AdminPageHeader + AdminCard.

import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import { formatDateFrShort } from "@/lib/format-date-fr";
import { bulkApproveReviews, bulkRejectReviews } from "@/server/actions/content-gen/review";
import { retryAllFailed } from "@/server/actions/content-gen/jobs";
import { ChargerRetouches } from "./ChargerRetouches";
import { rattraperPublicationsApprouvees } from "@/server/actions/content-gen/rattrapage-publication";
import {
  AGE_MAX_ACTUALITE_JOURS,
  PLAFOND_AFFICHAGE,
  PLAFOND_RATTRAPAGE,
  RAISON_ACTUALITE_PERIMEE,
  compterFichesARattraper,
  listerFichesARattraper,
  listerFichesMisesDeCote,
  type FicheRattrapage,
} from "@/server/content-gen/publication/rattrapage-publication";
import { contentTypeLabelFr } from "@/server/content-gen/shared/admin-labels";
import {
  WHERE_APPROUVE_A_PUBLIER,
  WHERE_ARTICLES_EN_LIGNE,
  WHERE_EN_RELECTURE,
} from "@/server/content-gen/shared/filtres-suivi-publications";
import {
  LIMITE_APPROBATION_MASSE,
  messageConfirmationApprobationMasse,
} from "@/server/content-gen/shared/limite-approbation-masse";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";

interface Props {
  adminPrefix: string;
}

export async function PublicationsStatusV2({ adminPrefix }: Props): Promise<React.ReactElement> {
  const [draft, review, approved, published, rejected] = await Promise.all([
    prisma.contentGenJob.findMany({
      where: { status: { in: ["queued", "running"] } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.reviewQueue.findMany({
      // 2026-12-16 — même définition que /review-queue (fiches en attente).
      where: WHERE_EN_RELECTURE,
      include: { job: true },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.reviewQueue.findMany({
      // 2026-09-02 — `promotedToTier1At` n'est posé que par `promoteToTier1` ;
      // `approveReview` publie sans le poser. Sans le filtre sur le statut du
      // job, les 258 publiés restaient dans « à publier » (314 affichés).
      where: WHERE_APPROUVE_A_PUBLIER,
      include: { job: true },
      orderBy: { reviewedAt: "desc" },
      take: 30,
    }),
    prisma.contentGenJob.findMany({
      where: { status: "published" },
      orderBy: { completedAt: "desc" },
      take: 30,
    }),
    prisma.contentGenJob.findMany({
      where: { status: "failed" },
      orderBy: { completedAt: "desc" },
      take: 30,
    }),
  ]);

  /**
   * 🔴 LES CINQ COMPTEURS AFFICHAIENT LE PLAFOND DES REQUÊTES, PAS LE TOTAL.
   * Chaque colonne lit `take: 30` puis titrait « Publié (en ligne) · 30 » :
   * avec cinq mille articles publiés, la colonne annonçait trente. Et comme
   * elle n'en montre que douze (`slice(0, 12)`), aucun des deux nombres
   * affichés ne disait quoi que ce soit de vrai sur le volume réel.
   *
   * On compte donc en base, et on dit à côté ce que la colonne montre.
   */
  const [nbDraft, nbReview, nbApproved, nbPublished, nbRejected, nbArticles] = await Promise.all([
    prisma.contentGenJob.count({ where: { status: { in: ["queued", "running"] } } }),
    prisma.reviewQueue.count({ where: WHERE_EN_RELECTURE }),
    prisma.reviewQueue.count({ where: WHERE_APPROUVE_A_PUBLIER }),
    prisma.contentGenJob.count({ where: { status: "published" } }),
    prisma.contentGenJob.count({ where: { status: "failed" } }),
    prisma.article.count({ where: WHERE_ARTICLES_EN_LIGNE }),
  ]);

  // Fiches approuvées jamais publiées (avant la PR 3619) : lecture seule, le bouton ne s'affiche que s'il y en a.
  const aRattraper = await compterFichesARattraper(prisma).catch(() => null);
  const [apercuPubliables, apercuMisesDeCote] = await Promise.all([
    listerFichesARattraper(prisma, PLAFOND_AFFICHAGE).catch(() => [] as FicheRattrapage[]),
    listerFichesMisesDeCote(prisma, PLAFOND_AFFICHAGE).catch(() => [] as FicheRattrapage[]),
  ]);

  const base = `/fr/${adminPrefix}/content-gen`;

  async function doBulkApprove(formData: FormData) {
    "use server";
    const min = Number(formData.get("minScore") ?? 75);
    await bulkApproveReviews(min, LIMITE_APPROBATION_MASSE);
  }
  async function doBulkReject(formData: FormData) {
    "use server";
    const max = Number(formData.get("maxScore") ?? 50);
    await bulkRejectReviews(max, 100);
  }
  async function doRattrapage() {
    "use server";
    await rattraperPublicationsApprouvees();
  }
  async function doRetryFailed() {
    "use server";
    await retryAllFailed();
  }

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Suivi des publications"
        description={`Vue d'ensemble : Brouillon → En relecture → Approuvé → Publié → Échec. « En relecture » = les mêmes contenus que la page Relecture. « Publié » compte les générations mises en ligne (${nbPublished}) ; le site compte ${nbArticles} articles en ligne (page Publications), car une régénération ne crée pas un nouvel article.`}
        actions={
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a
            href="/api/content-gen/export?type=jobs"
            className="admin-button-ghost"
            title="Export CSV de tous les jobs (10K max)"
          >
            Export CSV jobs
          </a>
        }
      />

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Actions groupées</h2>
        <p className="admin-meta-block">
          Traite d&apos;un coup les contenus en attente de relecture. Le score qualité va de 0 à
          100. L&apos;approbation en masse est limitée à {LIMITE_APPROBATION_MASSE} fiches par
          passage ; relancez-la pour les suivantes.
        </p>
        <div className="flex flex-wrap items-center gap-[var(--space-admin-4)]">
          <form action={doBulkApprove} className="flex items-center gap-[var(--space-admin-2)]">
            <label htmlFor="bulkMin" className="admin-meta">
              Score min
            </label>
            <input
              id="bulkMin"
              type="number"
              name="minScore"
              defaultValue={75}
              min={0}
              max={100}
              className="admin-input"
              style={{ width: 60 }}
            />
            <ConfirmSubmitButton
              className="admin-button"
              confirmMessage={messageConfirmationApprobationMasse()}
            >
              Approuver {LIMITE_APPROBATION_MASSE} fiches au plus (score ≥ min)
            </ConfirmSubmitButton>
          </form>
          <form action={doBulkReject} className="flex items-center gap-[var(--space-admin-2)]">
            <label htmlFor="bulkMax" className="admin-meta">
              Score max
            </label>
            <input
              id="bulkMax"
              type="number"
              name="maxScore"
              defaultValue={50}
              min={0}
              max={100}
              className="admin-input"
              style={{ width: 60 }}
            />
            <ConfirmSubmitButton
              className="admin-button-ghost"
              confirmMessage="Rejeter en masse tous les contenus en relecture dont le score est inférieur ou égal au maximum saisi ? Ces contenus, déjà générés et payés, ne seront pas publiés."
            >
              Rejeter en masse (score ≤ max)
            </ConfirmSubmitButton>
          </form>
          {aRattraper && aRattraper.nombre > 0 ? (
            <form action={doRattrapage}>
              <ConfirmSubmitButton
                className="admin-button-ghost"
                confirmMessage={`Publier maintenant ${aRattraper.nombre}${aRattraper.plafonne ? " (ou plus)" : ""} contenu${aRattraper.nombre > 1 ? "s" : ""} approuvé${aRattraper.nombre > 1 ? "s" : ""} jamais publié${aRattraper.nombre > 1 ? "s" : ""} (liste ci-dessous) ? Les actualités de plus de ${AGE_MAX_ACTUALITE_JOURS} jours sont exclues et restent intactes. Celles dont la publication est déjà en file sont ignorées ; la mise en ligne reste soumise aux gardes habituelles (fenêtre horaire, plafond du jour, porte qualité). 200 fiches au plus par passage.`}
              >
                Rattraper {aRattraper.nombre}
                {aRattraper.plafonne ? "+" : ""} publication{aRattraper.nombre > 1 ? "s" : ""}{" "}
                oubliée{aRattraper.nombre > 1 ? "s" : ""}
              </ConfirmSubmitButton>
            </form>
          ) : null}
          <form action={doRetryFailed}>
            <ConfirmSubmitButton
              className="admin-button-ghost"
              confirmMessage="Relancer TOUS les jobs en échec ? Chaque relance consomme un appel IA sous le plafond quotidien. Les échecs de cause permanente resteront en échec."
            >
              <RefreshCw size={14} aria-hidden="true" /> Relancer tous les échecs
            </ConfirmSubmitButton>
          </form>
        </div>
        <ChargerRetouches />
        <TableauxRattrapage
          publiables={apercuPubliables}
          misesDeCote={apercuMisesDeCote}
          nombrePubliables={aRattraper?.nombre ?? apercuPubliables.length}
        />
      </AdminCard>

      <div className="grid grid-cols-1 gap-[var(--space-admin-4)] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KanbanColumn title="Brouillon (en génération)" total={nbDraft} rows={draft} base={base} />
        <KanbanColumn
          title="En relecture"
          total={nbReview}
          rows={review.map((r) => r.job)}
          base={base}
        />
        <KanbanColumn
          title="Approuvé (en cours de mise en ligne)"
          total={nbApproved}
          rows={approved.map((a) => a.job)}
          base={base}
        />
        <KanbanColumn
          title="Générations publiées"
          total={nbPublished}
          rows={published}
          base={base}
        />
        <KanbanColumn title="En échec" total={nbRejected} rows={rejected} base={base} />
      </div>
    </AdminPageShell>
  );
}

function KanbanColumn({
  title,
  rows,
  base,
  total,
}: {
  title: string;
  /** Nombre réel en base — la liste, elle, est plafonnée. */
  total: number;
  rows: ReadonlyArray<{
    id: string;
    contentType: string;
    anchorVilleSlug: string | null;
    qualityScore: number | null;
    createdAt: Date;
  }>;
  base: string;
}) {
  return (
    <AdminCard variant="compact" className="min-h-[200px]">
      <h2 className="admin-h2 text-[length:var(--text-admin-sm)]">
        {title} · {total}
      </h2>
      {total > rows.slice(0, 12).length ? (
        <p className="admin-meta-small">
          {rows.slice(0, 12).length} affichée{rows.slice(0, 12).length > 1 ? "s" : ""} sur {total}
        </p>
      ) : null}
      <ul className="list-none p-0 text-[length:var(--text-admin-xs)]">
        {rows.slice(0, 12).map((r) => (
          <li
            key={r.id}
            className="border-b border-[color:var(--color-admin-border)] py-[var(--space-admin-2)]"
          >
            <Link href={`${base}/jobs/${r.id}`} className="admin-link" title={r.contentType}>
              <strong>{contentTypeLabelFr(r.contentType)}</strong>
              {r.anchorVilleSlug ? ` · ${r.anchorVilleSlug}` : null}
            </Link>
            <br />
            <span className="admin-meta">
              {r.qualityScore != null ? `score ${r.qualityScore}` : "—"} ·{" "}
              {formatDateFrShort(r.createdAt)}
            </span>
          </li>
        ))}
        {/* 2026-09-02 — l'ancien « … +N autres » valait toujours 18 (30 lignes
            chargées − 12 affichées) : l'indicateur « N affichées sur total »
            ci-dessus est le seul juste. */}
      </ul>
    </AdminCard>
  );
}

function TableauRattrapage({
  titre,
  libelle,
  fiches,
  avecRaison,
}: {
  titre: string;
  libelle: string;
  fiches: ReadonlyArray<FicheRattrapage>;
  avecRaison: boolean;
}) {
  return (
    <section className="mt-[var(--space-admin-4)]">
      <h3 className="admin-h2 text-[length:var(--text-admin-sm)]">{titre}</h3>
      {fiches.length === 0 ? (
        <p className="admin-meta">Aucun contenu.</p>
      ) : (
        <div className="admin-table-wrapper" tabIndex={0} role="region" aria-label={libelle}>
          <table className="admin-table">
            <caption className="sr-only">{libelle}</caption>
            <thead>
              <tr>
                <th scope="col">Titre</th>
                <th scope="col">Type</th>
                <th scope="col">Date</th>
                {avecRaison ? <th scope="col">Raison</th> : null}
              </tr>
            </thead>
            <tbody>
              {fiches.map((f) => (
                <tr key={f.id}>
                  <td>
                    {f.titre ?? "Sans titre"}
                    {f.retoucheLe ? (
                      <>
                        <br />
                        <span className="admin-meta-small">
                          Retouchée le {formatDateFrShort(new Date(f.retoucheLe))} · déjà chargée
                        </span>
                      </>
                    ) : null}
                  </td>
                  <td>{contentTypeLabelFr(f.contentType)}</td>
                  <td>{formatDateFrShort(f.createdAt)}</td>
                  {avecRaison ? <td>{RAISON_ACTUALITE_PERIMEE}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function TableauxRattrapage({
  publiables,
  misesDeCote,
  nombrePubliables,
}: {
  publiables: ReadonlyArray<FicheRattrapage>;
  misesDeCote: ReadonlyArray<FicheRattrapage>;
  nombrePubliables: number;
}) {
  if (publiables.length === 0 && misesDeCote.length === 0) return null;
  return (
    <div>
      <TableauRattrapage
        titre={`Sera publié par le rattrapage (${nombrePubliables})`}
        libelle="Contenus qui seront publiés par le rattrapage"
        fiches={publiables}
        avecRaison={false}
      />
      {nombrePubliables > publiables.length ? (
        <p className="admin-meta-small">
          {publiables.length} affiché{publiables.length > 1 ? "s" : ""} sur {nombrePubliables} ;{" "}
          {PLAFOND_RATTRAPAGE} au plus par passage.
        </p>
      ) : null}
      <TableauRattrapage
        titre={`Mis de côté, non publié (${misesDeCote.length}${misesDeCote.length >= PLAFOND_AFFICHAGE ? " ou plus" : ""})`}
        libelle="Contenus mis de côté par le rattrapage, avec la raison"
        fiches={misesDeCote}
        avecRaison
      />
    </div>
  );
}
