/**
 * Backups & DR (ADR 0032) — lectures pour le dashboard admin /infra/backups.
 * Lecture seule (prisma.backupRun / prisma.restoreDrill). Aucune écriture.
 */

import { prisma } from "@/lib/prisma";
import {
  ACCEPTED_GAP_COMPONENTS,
  BACKUP_COMPONENTS,
  COMPONENT_LABELS_FR,
  DRILL_STALE_DAYS,
  type BackupBanners,
  type BackupComponentValue,
  type BackupHistoryItem,
  type BackupHistoryPage,
  type BackupOverviewRow,
  type BackupStatusValue,
} from "./types";
import { resumeTaches } from "./format";
import { evaluerTache, TACHES_PLANIFIEES, type EtatTache } from "./taches";

const DAY_MS = 24 * 60 * 60 * 1000;

function toneFor(status: BackupStatusValue | null, rouge: boolean): BackupOverviewRow["tone"] {
  if (status == null) return "neutral";
  if (status === "failed" || rouge) return "destructive";
  if (status === "warning" || status === "skipped") return "warning";
  return "success";
}

/**
 * La copie HORAIRE de la base parle sous le type quotidien (`scripts/backup-lib.sh`) : ses comptes rendus
 * ne prouvent pas que la copie quotidienne tourne. Les `null` sont gardés à part : en SQL, `NOT … LIKE`
 * écarterait aussi les lignes sans valeur.
 */
const HORS_COPIE_HORAIRE = {
  AND: [
    { OR: [{ remotePath: null }, { NOT: { remotePath: { startsWith: "postgres/hourly/" } } }] },
    { OR: [{ failReason: null }, { NOT: { failReason: { startsWith: "copie horaire" } } }] },
  ],
};

/** État de chaque tâche planifiée, calculé maintenant (cf. `taches.ts`). */
export async function lireEtatsTaches(now: Date = new Date()): Promise<EtatTache[]> {
  const taches = BACKUP_COMPONENTS.filter((c) => !ACCEPTED_GAP_COMPONENTS.has(c)).flatMap((c) =>
    (TACHES_PLANIFIEES[c] ?? []).map((cadence) => ({ component: c, cadence })),
  );
  return Promise.all(
    taches.map(async ({ component, cadence }) => {
      const dernier = await prisma.backupRun.findFirst({
        where: { component, kind: cadence, ...HORS_COPIE_HORAIRE },
        orderBy: { startedAt: "desc" },
        select: { startedAt: true, status: true },
      });
      return evaluerTache(component, cadence, dernier, now);
    }),
  );
}

/** Vue d'ensemble : dernier backup + dernier drill réussi, par composant. */
export async function getBackupOverview(now: Date = new Date()): Promise<BackupOverviewRow[]> {
  const etats = await lireEtatsTaches(now);
  const rows = await Promise.all(
    BACKUP_COMPONENTS.map(async (component) => {
      const [lastRun, lastDrill] = await Promise.all([
        prisma.backupRun.findFirst({
          where: { component },
          orderBy: { startedAt: "desc" },
          select: {
            status: true,
            startedAt: true,
            sizeBytes: true,
            durationSec: true,
            destinations: true,
          },
        }),
        prisma.restoreDrill.findFirst({
          where: { component, status: "passed" },
          orderBy: { startedAt: "desc" },
          select: { startedAt: true },
        }),
      ]);

      const lastStatus = (lastRun?.status ?? null) as BackupStatusValue | null;
      const taches = etats.filter((t) => t.component === component);
      const arretee = taches.some((t) => t.situation === "arretee");
      const enEchec = taches.some((t) => t.situation === "en_echec");
      const lastDrillAt = lastDrill?.startedAt ?? null;
      const acceptedGap = ACCEPTED_GAP_COMPONENTS.has(component);
      const drillStale =
        !acceptedGap &&
        (lastDrillAt == null || now.getTime() - lastDrillAt.getTime() > DRILL_STALE_DAYS * DAY_MS);

      return {
        component: component as BackupComponentValue,
        label: COMPONENT_LABELS_FR[component],
        lastStatus,
        lastAt: lastRun?.startedAt ?? null,
        sizeBytes: lastRun?.sizeBytes ?? null,
        durationSec: lastRun?.durationSec ?? null,
        destinations: lastRun?.destinations ?? [],
        taches,
        arretee,
        enEchec,
        tone: acceptedGap ? "neutral" : toneFor(lastStatus, arretee || enEchec),
        lastDrillAt,
        drillStale,
        acceptedGap,
      } satisfies BackupOverviewRow;
    }),
  );
  return rows;
}

/** Historique paginé (optionnellement filtré par composant). */
export async function getBackupHistory(opts: {
  page: number;
  pageSize?: number;
  component?: BackupComponentValue;
}): Promise<BackupHistoryPage> {
  const pageSize = opts.pageSize ?? 25;
  const page = Math.max(1, opts.page);
  const where = opts.component ? { component: opts.component } : {};

  const [total, runs] = await Promise.all([
    prisma.backupRun.count({ where }),
    prisma.backupRun.findMany({
      where,
      orderBy: { startedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        component: true,
        kind: true,
        status: true,
        startedAt: true,
        durationSec: true,
        sizeBytes: true,
        destinations: true,
        failReason: true,
      },
    }),
  ]);

  const items: BackupHistoryItem[] = runs.map((r) => ({
    id: r.id,
    component: r.component as BackupComponentValue,
    componentLabel: COMPONENT_LABELS_FR[r.component as BackupComponentValue],
    kind: r.kind,
    status: r.status as BackupStatusValue,
    startedAt: r.startedAt,
    durationSec: r.durationSec,
    sizeBytes: r.sizeBytes,
    destinations: r.destinations,
    failReason: r.failReason,
  }));

  return { items, total, page, pageSize };
}

/** Bandeaux d'alerte calculés depuis la vue d'ensemble. */
export function computeBanners(overview: ReadonlyArray<BackupOverviewRow>): BackupBanners {
  const missed = overview.filter((o) => !o.acceptedGap && o.tone === "destructive");
  const stale = overview.filter((o) => !o.acceptedGap && o.drillStale);
  const details: string[] = [];
  for (const o of missed) {
    if (o.lastStatus === "failed") details.push(`${o.label} : dernière sauvegarde en échec`);
    else if (o.enEchec) details.push(`${o.label} : ${resumeTaches(o.taches, "en_echec")}`);
    if (o.arretee) details.push(`${o.label} : ${resumeTaches(o.taches, "arretee")}`);
  }
  return {
    missedBackup: missed.length > 0,
    cascading: false, // affiné via getBackupAlerts (consecutiveFailures)
    staleDrill: stale.length > 0,
    details,
  };
}

// ─── Intégration /alerts (source "backups", lecture DB locale) ───────────────
export interface BackupAlert {
  source: "backups";
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  url: string | null;
  createdAt: string | null;
}

/**
 * Alertes backups pour la page /alerts : dernier run ou dernière tâche en échec, tâche à l'arrêt, ou
 * drill périmé. Un composant jamais vu est dit en simple information. `adminPrefix` pour pointer vers /infra/backups.
 */
export async function getBackupAlerts(adminPrefix: string): Promise<BackupAlert[]> {
  const overview = await getBackupOverview();
  const url = `/fr/${adminPrefix}/infra/backups`;
  const alerts: BackupAlert[] = [];
  for (const o of overview) {
    if (o.acceptedGap) continue; // trou de sauvegarde assumé → aucune alerte
    if (o.lastStatus === "failed" || o.lastStatus == null) {
      alerts.push({
        source: "backups",
        severity: o.lastStatus == null ? "info" : "critical",
        title: `Sauvegarde ${o.label}`,
        detail: o.lastStatus == null ? "aucun compte rendu reçu" : "dernière sauvegarde en échec",
        url,
        createdAt: o.lastAt ? o.lastAt.toISOString() : null,
      });
    } else if (o.enEchec) {
      alerts.push({
        source: "backups",
        severity: "critical",
        title: `Sauvegarde ${o.label}`,
        detail: resumeTaches(o.taches, "en_echec"),
        url,
        createdAt: o.lastAt ? o.lastAt.toISOString() : null,
      });
    }
    if (o.arretee) {
      alerts.push({
        source: "backups",
        severity: "critical",
        title: `Sauvegarde ${o.label} à l'arrêt`,
        detail: resumeTaches(o.taches, "arretee"),
        url,
        createdAt: o.lastAt ? o.lastAt.toISOString() : null,
      });
    }
    if (o.drillStale) {
      alerts.push({
        source: "backups",
        severity: "warning",
        title: `Essai de restauration ${o.label} à refaire`,
        detail: `aucun test de restauration réussi depuis > ${DRILL_STALE_DAYS} j`,
        url,
        createdAt: o.lastDrillAt ? o.lastDrillAt.toISOString() : null,
      });
    }
  }
  return alerts;
}
