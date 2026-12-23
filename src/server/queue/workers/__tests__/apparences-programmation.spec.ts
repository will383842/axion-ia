/**
 * P-mesure-2 : le relevé des apparences est hebdomadaire, quotidien quand l'archive est allumée.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  ajouts: [] as Array<{ file: string; nom: string; opts: { repeat?: { pattern?: string } } }>,
}));

vi.mock("bullmq", () => {
  class Queue {
    constructor(private readonly nom: string) {}
    async add(nom: string, _data: unknown, opts: { repeat?: { pattern?: string } }) {
      d.ajouts.push({ file: this.nom, nom, opts });
    }
    async getRepeatableJobs() {
      return [];
    }
    async removeRepeatableByKey() {}
    async removeRepeatable() {
      return true;
    }
    async upsertJobScheduler() {}
    async getJobSchedulers() {
      return [];
    }
    async removeJobScheduler() {}
  }
  class Worker {
    on(): this {
      return this;
    }
  }
  return { Queue, Worker };
});
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({}),
  isBullmqDisabled: () => false,
}));

import { bootRepeatableJobs } from "@/server/queue/queues";
import {
  PATTERN_SEO_APPARENCES,
  PATTERN_SEO_APPARENCES_QUOTIDIEN,
} from "@/server/seo-pilotage/planification";

afterEach(() => vi.unstubAllEnvs());

async function motif(): Promise<string | undefined> {
  d.ajouts.length = 0;
  await bootRepeatableJobs();
  return d.ajouts.find((a) => a.nom === "apparences-gsc")?.opts.repeat?.pattern;
}

describe("programmation des apparences", () => {
  it("hebdomadaire sans l'archive", async () => {
    vi.stubEnv("GSC_APPARENCES_ARCHIVE_ENABLED", "");
    expect(await motif()).toBe(PATTERN_SEO_APPARENCES);
  });
  it("quotidienne avec l'archive", async () => {
    vi.stubEnv("GSC_APPARENCES_ARCHIVE_ENABLED", "true");
    expect(await motif()).toBe(PATTERN_SEO_APPARENCES_QUOTIDIEN);
  });
});
