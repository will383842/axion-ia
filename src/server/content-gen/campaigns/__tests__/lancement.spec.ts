import { beforeEach, describe, expect, it, vi } from "vitest";

const journal: string[] = [];
const findUnique = vi.fn();
const updateMany = vi.fn();
const txFindUnique = vi.fn();
const contexte = vi.fn();
const transaction = vi.fn();

const tx = {
  $executeRaw: async (s: TemplateStringsArray) => {
    journal.push(`sql:${s.join("?")}`);
    return 1;
  },
  coverageCampaign: {
    findUnique: (a: unknown) => {
      journal.push("lecture:tx");
      return txFindUnique(a);
    },
  },
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    coverageCampaign: {
      findUnique: (a: unknown) => findUnique(a),
      updateMany: (a: unknown) => updateMany(a),
    },
    $transaction: (fn: (t: unknown) => unknown, o: unknown) => {
      transaction(o);
      return fn(tx);
    },
  },
}));
vi.mock("@/features/console-contenus/campagnes/lire-nouvelle", () => ({
  lireContexteNouvelle: (m: unknown, db: unknown) => {
    journal.push(db === tx ? "contexte:tx" : "contexte:hors-tx");
    return contexte();
  },
}));
vi.mock("bullmq", () => ({ Queue: vi.fn() }));

import {
  avecVerrouLancement,
  basculerLancement,
  basculerReprise,
  controlerSousVerrou,
} from "../lancement";

const CAMPAGNE = {
  status: "draft",
  dailyArticles: 3,
  name: "c",
  contentTypeWeights: {},
  archivedAt: null,
};

beforeEach(() => {
  journal.length = 0;
  findUnique.mockReset();
  updateMany.mockReset().mockResolvedValue({ count: 1 });
  txFindUnique.mockReset().mockResolvedValue(CAMPAGNE);
  transaction.mockReset();
  contexte.mockReset().mockResolvedValue({
    plafondGenerationJour: 20,
    dejaUtiliseJour: 0,
    budgetJour: { valeur: 100, brideur: "test" },
  });
});

describe("avecVerrouLancement + controlerSousVerrou", () => {
  it("verrou pris avant toute lecture ; campagne et contexte lus avec tx", async () => {
    const r = await avecVerrouLancement((t) => controlerSousVerrou(t, "c1", new Date()));
    expect(r).toEqual({ ok: true, rythme: 3 });
    expect(journal).toEqual([
      "sql:SELECT pg_advisory_xact_lock(hashtext('f159-lancement'))",
      "lecture:tx",
      "contexte:tx",
    ]);
    expect(transaction).toHaveBeenCalledWith({ timeout: 120_000, maxWait: 15_000 });
  });

  it("campagne absente : refus", async () => {
    txFindUnique.mockResolvedValue(null);
    expect(await avecVerrouLancement((t) => controlerSousVerrou(t, "c1", new Date()))).toEqual({
      ok: false,
      message: "Cette campagne n'existe plus.",
    });
  });

  it("campagne archivée : refus", async () => {
    txFindUnique.mockResolvedValue({ ...CAMPAGNE, archivedAt: new Date() });
    expect(await avecVerrouLancement((t) => controlerSousVerrou(t, "c1", new Date()))).toEqual({
      ok: false,
      message: "Cette campagne est archivée : elle ne peut plus être lancée.",
    });
  });
});

describe("basculerLancement", () => {
  it("bascule gardée sur le statut lu", async () => {
    findUnique.mockResolvedValue({ status: "draft", startDate: null, recurringSchedule: null });
    const r = await basculerLancement("c1", "draft");
    expect(r).toEqual({ statut: "running", recurringSchedule: null });
    expect(updateMany.mock.calls[0]![0]).toMatchObject({
      where: { id: "c1", status: "draft" },
      data: { status: "running" },
    });
    expect(updateMany.mock.calls[0]![0].data).not.toHaveProperty("dailyArticles");
  });

  it("0 ligne écrite : campaign_changed", async () => {
    findUnique.mockResolvedValue({ status: "draft", startDate: null, recurringSchedule: null });
    updateMany.mockResolvedValue({ count: 0 });
    await expect(basculerLancement("c1", "draft")).rejects.toThrow("campaign_changed");
  });

  it("rythme réduit : écrit dans la même mise à jour", async () => {
    findUnique.mockResolvedValue({ status: "draft", startDate: null, recurringSchedule: null });
    await basculerLancement("c1", "draft", { rythme: 2 });
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany.mock.calls[0]![0].data).toMatchObject({ dailyArticles: 2 });
  });
});

describe("basculerReprise", () => {
  const pause = { status: "paused", pausedAt: null, startDate: null, startedAt: null };

  it("rythme réduit : écrit dans la même mise à jour, gardée sur « paused »", async () => {
    findUnique.mockResolvedValue(pause);
    const r = await basculerReprise("c1", { rythme: 4 });
    expect(r).toEqual({ ok: true, statut: "running", pausedAt: null });
    expect(updateMany.mock.calls[0]![0]).toEqual({
      where: { id: "c1", status: "paused" },
      data: { status: "running", pausedAt: null, dailyArticles: 4 },
    });
  });

  it("campagne qui n'est plus en pause : refus, rien écrit", async () => {
    findUnique.mockResolvedValue({ ...pause, status: "cancelled" });
    expect((await basculerReprise("c1")).ok).toBe(false);
    expect(updateMany).not.toHaveBeenCalled();
  });
});
