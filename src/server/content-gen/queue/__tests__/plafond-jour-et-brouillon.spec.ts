// @vitest-environment node
/** Plafond de dépense par jour + effacement du brouillon sur rejeu volontaire. */
import { DelayedError } from "bullmq";
import { describe, expect, it, vi } from "vitest";

const { updateManyMock, queryRawMock } = vi.hoisted(() => ({
  updateManyMock: vi.fn(),
  queryRawMock: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: queryRawMock,
    contentGenJob: { updateMany: updateManyMock, update: vi.fn() },
  },
}));

import {
  PLAFOND_JOUR_USD_DEFAUT,
  depenseDuJourParisUsd,
  plafondJourUsd,
  verifierPlafondJour,
} from "../plafond-jour";
import { effacerBrouillon, MARQUEUR_GENERATION_TERMINEE } from "../effacer-brouillon";
import { reporterAuLendemain } from "@/server/queue/workers/lib-pause-coupe-circuit";
import { requeueContentGenJob } from "@/server/content-gen/recovery/backlog-recovery";
import { readFileSync } from "node:fs";

describe("plafond par jour", () => {
  it("défaut 15, variable lue, valeur aberrante = défaut", () => {
    expect(PLAFOND_JOUR_USD_DEFAUT).toBe(15);
    expect(plafondJourUsd({})).toBe(15);
    expect(plafondJourUsd({ CONTENT_GEN_PLAFOND_JOUR_USD: "7.5" })).toBe(7.5);
    expect(plafondJourUsd({ CONTENT_GEN_PLAFOND_JOUR_USD: "abc" })).toBe(15);
    expect(plafondJourUsd({ CONTENT_GEN_PLAFOND_JOUR_USD: "0" })).toBe(15);
  });

  it("sous le plafond : on génère ; au plafond : on retient", async () => {
    expect((await verifierPlafondJour(async () => 14.99, 15, false)).retenu).toBe(false);
    const v = await verifierPlafondJour(async () => 15, 15, false);
    expect(v).toMatchObject({ retenu: true, motif: "plafond_atteint" });
  });

  it("brouillon déjà payé : jamais retenu, même au-dessus du plafond (registre non lu)", async () => {
    const lire = vi.fn(async () => 99);
    expect((await verifierPlafondJour(lire, 15, true)).retenu).toBe(false);
    expect(lire).not.toHaveBeenCalled();
  });

  it("registre illisible (erreur ou NaN) : on reporte", async () => {
    const e = await verifierPlafondJour(async () => Promise.reject(new Error("db")), 15, false);
    expect(e).toMatchObject({ retenu: true, motif: "registre_illisible" });
    const n = await verifierPlafondJour(async () => Number.NaN, 15, false);
    expect(n).toMatchObject({ retenu: true, motif: "registre_illisible" });
  });

  it("lit le registre depuis minuit de Paris", async () => {
    queryRawMock.mockResolvedValueOnce([{ total: 3.25 }]);
    const total = await depenseDuJourParisUsd(new Date("2026-12-16T12:00:00Z"));
    expect(total).toBe(3.25);
    const gte = queryRawMock.mock.calls[0]?.[1] as Date;
    expect(gte.toISOString()).toBe("2026-12-15T23:00:00.000Z");
  });

  it("ne compte que les lignes rattachées à content_gen_jobs (pas equipe_page, visio…)", async () => {
    queryRawMock.mockResolvedValueOnce([{ total: 0 }]);
    await depenseDuJourParisUsd(new Date("2026-12-16T12:00:00Z"));
    const sql = (queryRawMock.mock.calls.at(-1)?.[0] as string[]).join("?");
    expect(sql).toContain('"jobId" IN (SELECT id FROM content_gen_jobs)');
    expect(sql).toContain("FROM cost_ledger");
  });

  it("report : date fixée, DelayedError, aucun essai consommé", async () => {
    const moveToDelayed = vi.fn().mockResolvedValue(undefined);
    const echeance = new Date("2026-12-17T06:00:00Z");
    await expect(
      reporterAuLendemain({ moveToDelayed, token: "t" } as never, echeance),
    ).rejects.toBeInstanceOf(DelayedError);
    expect(moveToDelayed).toHaveBeenCalledWith(echeance.getTime(), "t");
  });

  it("le worker applique le garde avant le passage à running", () => {
    const src = readFileSync("src/server/queue/workers/content-gen-worker.ts", "utf8");
    const iGarde = src.indexOf("verifierPlafondJour(");
    const iRunning = src.indexOf('data: { status: "running", startedAt');
    expect(iGarde).toBeGreaterThan(0);
    expect(iGarde).toBeLessThan(iRunning);
  });
});

describe("effacement du brouillon sur rejeu volontaire", () => {
  const job = {
    id: "j1",
    contentType: "blog_article",
    targetSearchIntent: "informational",
    inputPayload: {},
    retryCount: 0,
  };
  const file = () => ({
    getJob: vi.fn().mockResolvedValue(null),
    add: vi.fn().mockResolvedValue({}),
  });

  it("effacerBrouillon ne vise que les sorties portant le marqueur", async () => {
    updateManyMock.mockResolvedValueOnce({ count: 1 });
    expect(
      await effacerBrouillon({ contentGenJob: { updateMany: updateManyMock } } as never, "j1"),
    ).toBe(true);
    const arg = updateManyMock.mock.calls.at(-1)?.[0];
    expect(arg.where).toEqual({
      id: "j1",
      outputJsonRaw: { path: [MARQUEUR_GENERATION_TERMINEE], equals: true },
    });
  });

  it("rejeu console (option) : brouillon effacé", async () => {
    updateManyMock.mockClear();
    updateManyMock.mockResolvedValue({ count: 1 });
    expect(await requeueContentGenJob(file() as never, job, { effacerBrouillon: true })).toBe(true);
    expect(updateManyMock).toHaveBeenCalledOnce();
  });

  it("reprise automatique (sans option) : brouillon gardé", async () => {
    updateManyMock.mockClear();
    expect(await requeueContentGenJob(file() as never, job)).toBe(true);
    expect(updateManyMock).not.toHaveBeenCalled();
  });

  it("job en vol : rien n'est effacé", async () => {
    updateManyMock.mockClear();
    const q = {
      getJob: vi.fn().mockResolvedValue({ getState: async () => "active" }),
      add: vi.fn(),
    };
    expect(await requeueContentGenJob(q as never, job, { effacerBrouillon: true })).toBe(false);
    expect(updateManyMock).not.toHaveBeenCalled();
  });

  it("retryJob et retryAllFailed passent l'option ; les balayages non", () => {
    const actions = readFileSync("src/server/actions/content-gen/jobs.ts", "utf8");
    expect(actions.match(/effacerBrouillon: true/g)).toHaveLength(2);
    const reprise = readFileSync("src/server/content-gen/recovery/backlog-recovery.ts", "utf8");
    expect(reprise).not.toMatch(/requeueContentGenJob\(queue, job, \{/);
  });
});
