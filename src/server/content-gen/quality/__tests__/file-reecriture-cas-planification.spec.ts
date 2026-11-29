// @vitest-environment node
/**
 * La CADENCE de la file de réécriture des articles « cas » (relecture PR #2630).
 *
 * Le worker ne fait rien tant que `CAS_REECRITURE_ACTIVE` est éteint, mais le
 * répétable, lui, est posé TOUJOURS : `bootRepeatableJobs()` l'enregistre au
 * démarrage du process `pnpm worker`. Ce test épingle les trois valeurs qui
 * décident du déclenchement — pattern « 37 9 * * * », fuseau « Europe/Paris »,
 * jobId « cas-reecriture-quotidienne-cron » — et la purge exhaustive qui remet
 * la cadence à jour.
 *
 * Mutations qui font rougir :
 *  · changer la minute ou l'heure du pattern ;
 *  · retirer `tz` (la cadence glisserait de deux heures entre l'été et l'hiver) ;
 *  · changer le jobId (deux répétables, donc deux passages par jour) ;
 *  · retirer `bootRepeatableJobs` → plus aucun job planifié.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  ajouts: [] as Array<{ file: string; nom: string; data: unknown; opts: Record<string, unknown> }>,
  retraits: [] as Array<{ file: string; cle: string }>,
  anciens: [{ key: "ancienne-cle-cas", name: "reecriture-quotidienne", pattern: "37 8 * * *" }],
}));

vi.mock("bullmq", () => {
  class Queue {
    constructor(private readonly nom: string) {}
    async add(nom: string, data: unknown, opts: Record<string, unknown>) {
      d.ajouts.push({ file: this.nom, nom, data, opts });
    }
    async getRepeatableJobs() {
      return this.nom === "cas-reecriture" ? d.anciens : [];
    }
    async removeRepeatableByKey(cle: string) {
      d.retraits.push({ file: this.nom, cle });
    }
    async removeRepeatable() {
      return true;
    }
    async upsertJobScheduler() {}
    async getJobSchedulers() {
      return [];
    }
    async removeJobScheduler() {}
  }
  return { Queue };
});
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({}),
  isBullmqDisabled: () => false,
}));

import { bootRepeatableJobs, PATTERN_REECRITURE_CAS } from "@/server/queue/queues";

beforeEach(() => {
  d.ajouts.length = 0;
  d.retraits.length = 0;
});

describe("programmation quotidienne de la réécriture des cas", () => {
  it("9 h 37 à Paris : pattern, fuseau et jobId, après purge des répétables existants", async () => {
    await bootRepeatableJobs();

    expect(PATTERN_REECRITURE_CAS).toBe("37 9 * * *");

    const ajouts = d.ajouts.filter((a) => a.file === "cas-reecriture");
    expect(ajouts).toHaveLength(1);
    expect(ajouts[0]!.opts["repeat"]).toEqual({ pattern: "37 9 * * *", tz: "Europe/Paris" });
    expect(ajouts[0]!.opts["jobId"]).toBe("cas-reecriture-quotidienne-cron");
    expect(d.retraits).toContainEqual({ file: "cas-reecriture", cle: "ancienne-cle-cas" });
  });
});
