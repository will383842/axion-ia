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
  contentGenJob: { count: async () => 0 },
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
    contentGenConfig: { findUnique: (a: unknown) => lireHistorique(a) },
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
const retirer = vi.fn();
const ecrireConfig = vi.fn();
const lireHistorique = vi.fn();
vi.mock("bullmq", () => ({
  Queue: vi
    .fn()
    .mockImplementation(() => ({ removeRepeatable: (...a: unknown[]) => retirer(...a) })),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  writeContentGenConfig: (...a: unknown[]) => ecrireConfig(...a),
}));

import {
  avecVerrouLancement,
  basculerLancement,
  basculerReprise,
  controlerSousVerrou,
  noterReprise,
  retirerAncienRepetable,
} from "../lancement";

const CAMPAGNE = {
  status: "draft",
  dailyArticles: 3,
  name: "c",
  contentTypeWeights: {},
  archivedAt: null,
  totalTargetCount: 10,
  generatedCount: 0,
  durationMode: "fixed",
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
    expect(r).toEqual({ ok: true, rythme: 3, autres: 0, avertissement: null });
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
      where: { id: "c1", status: "draft", archivedAt: null },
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
      where: { id: "c1", status: "paused", archivedAt: null },
      data: { status: "running", pausedAt: null, dailyArticles: 4 },
    });
  });

  it("campagne qui n'est plus en pause : refus, rien écrit", async () => {
    findUnique.mockResolvedValue({ ...pause, status: "cancelled" });
    expect((await basculerReprise("c1")).ok).toBe(false);
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe("répétable hérité : hors de la transaction", () => {
  it("la bascule ne touche pas à la file ; retirerAncienRepetable le fait", async () => {
    process.env.REDIS_URL = "redis://test.invalid:6379";
    findUnique.mockResolvedValue({
      status: "draft",
      startDate: null,
      recurringSchedule: "0 9 * * 1",
    });
    const r = await basculerLancement("c1", "draft");
    expect(retirer).not.toHaveBeenCalled();
    await retirerAncienRepetable("c1", r.recurringSchedule);
    expect(retirer).toHaveBeenCalledWith(
      "campaign-c1-recurring",
      { pattern: "0 9 * * 1", tz: "Europe/Paris" },
      "campaign-c1-recurring",
    );
  });

  it("sans récurrence : rien", async () => {
    retirer.mockReset();
    await retirerAncienRepetable("c1", null);
    expect(retirer).not.toHaveBeenCalled();
  });
});

describe("noterReprise", () => {
  it("ajoute en tête de campaign_pause_history, par le chemin audité", async () => {
    lireHistorique.mockResolvedValue({ value: [{ campaignId: "ancienne" }] });
    ecrireConfig.mockReset().mockResolvedValue(undefined);
    await noterReprise("c1", new Date("2026-12-01T10:00:00Z"), "a@exemple.test");
    const [cle, valeur, auteur] = ecrireConfig.mock.calls[0]!;
    expect([cle, auteur]).toEqual(["campaign_pause_history", "a@exemple.test"]);
    expect(valeur).toMatchObject([
      { campaignId: "c1", pausedAt: "2026-12-01T10:00:00.000Z" },
      { campaignId: "ancienne" },
    ]);
  });

  it("échec d'écriture : ne bloque pas la reprise ; sans date de pause : rien", async () => {
    lireHistorique.mockResolvedValue(null);
    ecrireConfig.mockReset().mockRejectedValue(new Error("rate_limited"));
    await expect(noterReprise("c1", new Date(), "a@exemple.test")).resolves.toBeUndefined();
    ecrireConfig.mockReset();
    await noterReprise("c1", null, "a@exemple.test");
    expect(ecrireConfig).not.toHaveBeenCalled();
  });
});

describe("M3 : une campagne qui ne produira rien n'est ni lancée ni reprise", () => {
  const PASSE = new Date("2026-01-05T08:00:00.000Z");
  const FUTUR = new Date(Date.now() + 30 * 86_400_000);
  const controler = () =>
    avecVerrouLancement((t) => controlerSousVerrou(t, "c1", new Date(), { reduire: true }));

  it.each([
    [
      "date de fin passée",
      { endDate: PASSE },
      "est déjà passée : repoussez-la avant de la lancer.",
    ],
    [
      "date de fin avant le début",
      { startDate: new Date(Date.now() + 60 * 86_400_000), endDate: FUTUR },
      "tombe avant son début : repoussez-la avant de la lancer.",
    ],
    [
      "0 par jour, reprise",
      { status: "paused", dailyArticles: 0 },
      "réglée à 0 article par jour : fixez son rythme avant de la reprendre.",
    ],
    ["plus rien à écrire", { generatedCount: 10 }, "Cette campagne n'a plus d'article à écrire."],
  ])("%s : refusée", async (_n, extra, message) => {
    txFindUnique.mockResolvedValue({ ...CAMPAGNE, ...extra });
    const r = await controler();
    expect(r.ok).toBe(false);
    expect(r.ok ? "" : r.message).toContain(message);
  });

  it("sans limite de volume et sans date de fin : lançable", async () => {
    txFindUnique.mockResolvedValue({
      ...CAMPAGNE,
      durationMode: "unlimited",
      generatedCount: 500,
      endDate: null,
    });
    expect(await controler()).toMatchObject({ ok: true });
  });

  it("programmation : le départ pris en compte est la date demandée", async () => {
    txFindUnique.mockResolvedValue({ ...CAMPAGNE, endDate: FUTUR });
    const r = await avecVerrouLancement((t) =>
      controlerSousVerrou(t, "c1", new Date(), {
        depart: new Date(FUTUR.getTime() + 86_400_000),
      }),
    );
    expect(r.ok ? "" : r.message).toContain("tombe avant son début");
  });
});
