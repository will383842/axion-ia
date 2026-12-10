/**
 * C9b (L2) — les répétitions des 4 tâches retirées sont nettoyées dans Redis,
 * et aucun `start*Worker` n'est oublié (squelette non démarré).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { nettoyerRepetitionsRetirees, REPETITIONS_RETIREES } from "../repetitions-retirees";

const RACINE = join(__dirname, "..");

function faussesFiles() {
  const appels: string[] = [];
  const creer = (nom: string) => ({
    removeRepeatable: vi.fn(async (...a: unknown[]) => {
      appels.push(`remove:${nom}:${String(a[2])}`);
    }),
    drain: vi.fn(async () => {
      appels.push(`drain:${nom}`);
    }),
    close: vi.fn(async () => {}),
  });
  return { appels, creer };
}

describe("REPETITIONS_RETIREES", () => {
  it("couvre les 4 files retirées", () => {
    expect(REPETITIONS_RETIREES.map((e) => e.file).sort()).toEqual([
      "content-keyword-sync",
      "gsc-hcu-monitor",
      "keyword-opportunity-detector",
      "site-route-gsc",
    ]);
  });
  it("chaque entrée porte un motif écrit", () => {
    for (const e of REPETITIONS_RETIREES) expect(e.motif.length).toBeGreaterThan(10);
  });
});

describe("nettoyerRepetitionsRetirees", () => {
  it("retire chaque répétition et vide waiting/delayed, sans obliterate", async () => {
    const { appels, creer } = faussesFiles();
    await nettoyerRepetitionsRetirees(creer);
    for (const e of REPETITIONS_RETIREES) {
      if (e.jobId) expect(appels).toContain(`remove:${e.file}:${e.jobId}`);
      expect(appels).toContain(`drain:${e.file}`);
    }
  });
  it("une file en erreur n'arrête pas les autres", async () => {
    const { appels, creer } = faussesFiles();
    let n = 0;
    const creerCasse = (nom: string) => {
      const f = creer(nom);
      if (n++ === 0)
        f.drain = vi.fn(async () => {
          throw new Error("redis");
        });
      return f;
    };
    await expect(nettoyerRepetitionsRetirees(creerCasse)).resolves.toBeUndefined();
    expect(appels.filter((a) => a.startsWith("drain:")).length).toBe(
      REPETITIONS_RETIREES.length - 1,
    );
  });
});

describe("worker.ts et queues.ts ne démarrent ni n'ajoutent plus ces tâches", () => {
  const worker = readFileSync(join(RACINE, "worker.ts"), "utf8");
  const queues = readFileSync(join(RACINE, "queues.ts"), "utf8");
  it("worker.ts", () => {
    for (const nom of [
      "startKeywordSyncWorker",
      "startKeywordOpportunityDetectorWorker",
      "startSiteRouteGscWorker",
      "startGscHcuMonitorWorker",
      "GSC_HCU_MONITOR_ENABLED",
    ])
      expect(worker).not.toContain(nom);
  });
  it("queues.ts n'ajoute aucune de ces répétitions et appelle le nettoyage", () => {
    for (const id of [
      "content-keyword-sync-cron",
      "keyword-opportunity-detector-cron",
      "site-route-gsc-cron",
    ])
      expect(queues).not.toContain(id);
    expect(queues).toContain("nettoyerRepetitionsRetirees");
  });
});

describe("inventaire : tout start*Worker exporté par workers/*.ts est démarré", () => {
  it("aucun squelette oublié", () => {
    const dir = join(RACINE, "workers");
    const worker = readFileSync(join(RACINE, "worker.ts"), "utf8");
    const oublies: string[] = [];
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts"))) {
      const src = readFileSync(join(dir, f), "utf8");
      for (const m of src.matchAll(/export (?:async )?function (start\w+Worker)\b/g)) {
        const nom = m[1]!;
        const appels = worker.match(new RegExp(`\\b${nom}\\(`, "g"))?.length ?? 0;
        if (appels === 0) oublies.push(`${f}:${nom}`);
      }
    }
    expect(oublies).toEqual([]);
  });
});
