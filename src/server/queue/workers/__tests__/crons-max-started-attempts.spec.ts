/**
 * Boucle des tâches planifiées — chaque worker de cron passe `maxStartedAttempts`
 * (valeur partagée MAX_DEMARRAGES_CRON) : un cron dont le verrou expire échappe à
 * maxStalledCount et serait rejoué sans fin.
 *
 * Test statique (lecture du source) : ces workers importent chacun une pile lourde
 * (Prisma, NextAuth, fournisseurs d'IA) qu'il est inutile de simuler pour vérifier une option.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_DEMARRAGES_CRON } from "@/server/queue/lib/max-demarrages-cron";

const WORKERS = [
  "embeddings-backfill-worker",
  "site-route-discovery-worker",
  "content-tier-lifecycle-worker",
  "content-similarity-monitor-worker",
  "content-keyword-sync-worker",
  "content-orchestrator-worker",
  "content-monitoring-worker",
  "content-rss-fetch-worker",
  "content-news-lifecycle-worker",
  "content-web-vitals-monitor-worker",
  "brand-voice-drift-monitor",
  "keyword-opportunity-detector",
  "content-psi-monitor-worker",
  "seo-pilotage-worker",
  "retention-purge-worker",
  "calendly-poll-worker",
] as const;

describe("workers de cron — maxStartedAttempts", () => {
  it("MAX_DEMARRAGES_CRON vaut 3", () => {
    expect(MAX_DEMARRAGES_CRON).toBe(3);
  });

  it.each(WORKERS)("%s passe maxStartedAttempts à chaque new Worker", (fichier) => {
    const source = readFileSync(join(__dirname, "..", `${fichier}.ts`), "utf8");
    expect(source).toContain(
      'import { MAX_DEMARRAGES_CRON } from "@/server/queue/lib/max-demarrages-cron"',
    );
    const workers = source.match(/new Worker\b/g)?.length ?? 0;
    const options = source.match(/maxStartedAttempts: MAX_DEMARRAGES_CRON,/g)?.length ?? 0;
    expect(workers).toBeGreaterThan(0);
    expect(options).toBe(workers);
  });
});
