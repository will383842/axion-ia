/** Plan 365 — ports de reprise : place rendue, budget en dollars, reprise, remise en jeu. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  executeRaw: vi.fn(),
  queryRaw: vi.fn(),
  providerFind: vi.fn(),
  jobFindMany: vi.fn(),
  jobFindUnique: vi.fn(),
  jobUpdateMany: vi.fn(),
  cfgFind: vi.fn(),
  cfgUpsert: vi.fn(),
  requeue: vi.fn(),
  sadd: vi.fn(),
  expire: vi.fn(),
  alerte: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $executeRaw: m.executeRaw,
    $queryRaw: m.queryRaw,
    providerConfig: { findUnique: m.providerFind },
    contentGenJob: {
      findMany: m.jobFindMany,
      findUnique: m.jobFindUnique,
      updateMany: m.jobUpdateMany,
    },
    contentGenConfig: { findUnique: m.cfgFind, upsert: m.cfgUpsert },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { sadd: m.sadd, expire: m.expire, smembers: vi.fn() } }));
vi.mock("../../recovery/backlog-recovery", () => ({ requeueContentGenJob: m.requeue }));
vi.mock("../../shared/content-gen-alerts", () => ({ alertPlan365Reportes: m.alerte }));

import { creerPortsPlan365, lireBudgetPlan365, rendreVerrouJourPlan365 } from "../plan-365-io";
import { ErreurSujetIsole } from "../erreur-sujet";
import { remettreJobEnJeu, remettrePerimeEnJeu } from "../vue-console-io";

const ENV = process.env["CONTENT_GEN_BLOG_CLAUDE"];
beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  process.env["CONTENT_GEN_BLOG_CLAUDE"] = "true";
});
afterEach(() => {
  if (ENV === undefined) delete process.env["CONTENT_GEN_BLOG_CLAUDE"];
  else process.env["CONTENT_GEN_BLOG_CLAUDE"] = ENV;
});

describe("rendreVerrouJourPlan365", () => {
  it("décrémente le compteur du jour seulement (jamais sous zéro, jamais un autre jour)", async () => {
    m.executeRaw.mockResolvedValue(1);
    await rendreVerrouJourPlan365("2026-12-10");
    const [strings, ...valeurs] = m.executeRaw.mock.calls[0]!;
    const sql = (strings as string[]).join("?");
    expect(sql).toContain("GREATEST(");
    expect(sql).toContain("- 1, 0");
    expect(valeurs).toEqual(["2026-12-10", "plan365_dernier_jour", "2026-12-10"]);
  });
});

describe("lireBudgetPlan365", () => {
  const plafonds = {
    enabled: true,
    monthlyCapUsd: 100,
    extraConfig: {
      blog_claude_daily_cap_usd: 10,
      blog_claude_monthly_cap_usd: 200,
      blog_claude_reserve_qualiopi_usd: 20,
      blog_claude_juge_max_jour: 50,
    },
  };

  it("hors chemin Claude : non applicable (aucune lecture)", async () => {
    process.env["CONTENT_GEN_BLOG_CLAUDE"] = "false";
    expect(await lireBudgetPlan365()).toBe("non_applicable");
    expect(m.providerFind).not.toHaveBeenCalled();
  });

  it("reste du jour = plafond jour − dépense ; reste du mois = le plus strict (contenu / global − réserve)", async () => {
    m.providerFind.mockResolvedValue(plafonds);
    // jour contenu, mois contenu, mois tout
    m.queryRaw
      .mockResolvedValueOnce([{ total: 4 }])
      .mockResolvedValueOnce([{ total: 60 }])
      .mockResolvedValueOnce([{ total: 70 }]);
    // mois contenu : 200 − 60 = 140 ; global : 100 − 20 − 70 = 10 → 10.
    expect(await lireBudgetPlan365()).toEqual({ resteJourUsd: 6, resteMoisUsd: 10 });
  });

  it.each([
    ["plafond du jour absent", { ...plafonds, extraConfig: {} }],
    ["fournisseur désactivé", { ...plafonds, enabled: false }],
    ["ligne absente", null],
  ])("%s → null (sujet reporté, jamais enfilé à l'aveugle)", async (_n, ligne) => {
    m.providerFind.mockResolvedValue(ligne);
    expect(await lireBudgetPlan365()).toBeNull();
  });

  it("base en erreur → null", async () => {
    m.providerFind.mockRejectedValue(new Error("db"));
    expect(await lireBudgetPlan365()).toBeNull();
  });
});

describe("ports de reprise", () => {
  it("jobsPlanTermines : seulement failed/cancelled, identifiant du sujet dérivé de la clé", async () => {
    m.jobFindMany.mockResolvedValue([
      {
        id: "j1",
        idempotencyKey: "plan365:v1:C002",
        status: "failed",
        errorMessage: "x",
        retryCount: 1,
      },
    ]);
    const r = await creerPortsPlan365(null).jobsPlanTermines();
    expect(m.jobFindMany.mock.calls[0]![0].where).toEqual({
      idempotencyKey: { startsWith: "plan365:v1:" },
      status: { in: ["failed", "cancelled"] },
    });
    expect(r).toEqual([
      { id: "j1", idSujet: "C002", status: "failed", errorMessage: "x", retryCount: 1 },
    ]);
  });

  it("reprendreJob passe par la remise en file existante (jamais de doublon d'un job en vol)", async () => {
    m.jobFindUnique.mockResolvedValue({
      id: "j1",
      contentType: "blog_from_title",
      targetSearchIntent: "informational",
      inputPayload: {},
      retryCount: 1,
    });
    m.requeue.mockResolvedValue(true);
    const queue = { add: vi.fn() } as never;
    const ok = await creerPortsPlan365(queue).reprendreJob({
      id: "j1",
      idSujet: "C002",
      status: "failed",
      errorMessage: null,
      retryCount: 1,
    });
    expect(ok).toBe(true);
    expect(m.requeue).toHaveBeenCalledWith(queue, expect.objectContaining({ id: "j1" }));
    // Le job repris est noté dans l'ensemble du jour (3 jours d'expiration).
    expect(m.sadd).toHaveBeenCalledWith(
      expect.stringMatching(/^plan365:repris:\d{4}-\d{2}-\d{2}$/),
      "j1",
    );
    expect(m.expire).toHaveBeenCalledWith(expect.stringMatching(/^plan365:repris:/), 3 * 24 * 3600);
    m.sadd.mockClear();
    m.requeue.mockResolvedValue(false);
    expect(
      await creerPortsPlan365(queue).reprendreJob({
        id: "j1",
        idSujet: "C002",
        status: "failed",
        errorMessage: null,
        retryCount: 1,
      }),
    ).toBe(false);
    expect(m.sadd).not.toHaveBeenCalled();
  });

  it("reprendreJob : une panne Redis à la note ne fait pas échouer la reprise", async () => {
    m.jobFindUnique.mockResolvedValue({
      id: "j1",
      contentType: "blog_from_title",
      targetSearchIntent: "informational",
      inputPayload: {},
      retryCount: 1,
    });
    m.requeue.mockResolvedValue(true);
    m.sadd.mockRejectedValue(new Error("redis"));
    const ok = await creerPortsPlan365({ add: vi.fn() } as never).reprendreJob({
      id: "j1",
      idSujet: "C002",
      status: "failed",
      errorMessage: null,
      retryCount: 1,
    });
    expect(ok).toBe(true);
  });

  it("reprendreJob sans file (Redis absent) lève : la place est rendue par le tick", async () => {
    await expect(
      creerPortsPlan365(null).reprendreJob({
        id: "j1",
        idSujet: "C002",
        status: "failed",
        errorMessage: null,
        retryCount: 0,
      }),
    ).rejects.toThrow();
  });

  it.each([
    ["ligne inchangée, file qui répond", "failed", true, true],
    ["ligne déjà remise `queued`", "queued", true, false],
    ["file en panne", "failed", false, false],
  ])("C20, remise en file en échec (%s)", async (_cas, statutRelu, fileRepond, isole) => {
    const ligne = {
      id: "j1",
      contentType: "blog_from_title",
      targetSearchIntent: "informational",
      inputPayload: {},
      retryCount: 1,
    };
    m.jobFindUnique
      .mockResolvedValueOnce({ ...ligne, status: "failed" })
      .mockResolvedValueOnce({ status: statutRelu });
    m.requeue.mockRejectedValue(new Error("remise refusée"));
    const getJob = fileRepond
      ? vi.fn().mockResolvedValue(null)
      : vi.fn().mockRejectedValue(new Error("redis"));
    const err = await creerPortsPlan365({ getJob } as never)
      .reprendreJob({
        id: "j1",
        idSujet: "C002",
        status: "failed",
        errorMessage: null,
        retryCount: 1,
      })
      .catch((e: unknown) => e);
    expect((err as Error).message).toContain("remise refusée");
    expect(err instanceof ErreurSujetIsole).toBe(isole);
  });

  it("alerter envoie l'alerte puis mémorise la signature", async () => {
    m.cfgUpsert.mockResolvedValue({});
    await creerPortsPlan365(null).alerter(
      "sig",
      { reportes: 1, perimes: 0, bloques: 0, enReprise: 0 },
      "2026-12-10",
    );
    expect(m.alerte).toHaveBeenCalledWith(
      { reportes: 1, perimes: 0, bloques: 0, enReprise: 0 },
      "2026-12-10",
    );
    expect(m.cfgUpsert.mock.calls[0]![0].update.value).toEqual({ signature: "sig" });
  });

  it("remisEnJeu lit la liste d'identifiants (tolérant au contenu invalide)", async () => {
    m.cfgFind.mockResolvedValue({ value: { ids: ["C001", 3, null] } });
    expect([...(await creerPortsPlan365(null).remisEnJeu())]).toEqual(["C001"]);
    m.cfgFind.mockResolvedValue(null);
    expect((await creerPortsPlan365(null).remisEnJeu()).size).toBe(0);
  });
});

describe("remise en jeu depuis la console", () => {
  it("un job failed : compteur à zéro, marqueur, garde sur l'état de départ", async () => {
    m.jobFindUnique.mockResolvedValue({
      id: "j1",
      idempotencyKey: "plan365:v1:C002",
      status: "failed",
      errorMessage: "Plafond du jour atteint",
    });
    m.jobUpdateMany.mockResolvedValue({ count: 1 });
    expect(await remettreJobEnJeu("j1")).toEqual({ ok: true });
    const arg = m.jobUpdateMany.mock.calls[0]![0];
    expect(arg.where).toEqual({ id: "j1", status: "failed" });
    expect(arg.data.retryCount).toBe(0);
    expect(arg.data.errorMessage).toBe("[remis en jeu] Plafond du jour atteint");
  });

  it("un job annulé (écarté) peut être remis en jeu ; un job en cours, non ; un autre job, non", async () => {
    m.jobUpdateMany.mockResolvedValue({ count: 1 });
    m.jobFindUnique.mockResolvedValue({
      id: "j1",
      idempotencyKey: "plan365:v1:C002",
      status: "cancelled",
      errorMessage: "plan365_doublon_publie: x",
    });
    expect((await remettreJobEnJeu("j1")).ok).toBe(true);
    m.jobFindUnique.mockResolvedValue({
      id: "j1",
      idempotencyKey: "plan365:v1:C002",
      status: "running",
      errorMessage: null,
    });
    expect((await remettreJobEnJeu("j1")).ok).toBe(false);
    m.jobFindUnique.mockResolvedValue({
      id: "j2",
      idempotencyKey: "campagne:42",
      status: "failed",
      errorMessage: null,
    });
    expect((await remettreJobEnJeu("j2")).ok).toBe(false);
  });

  it("le job a changé entre-temps (déjà repris) → refus, rien d'écrasé", async () => {
    m.jobFindUnique.mockResolvedValue({
      id: "j1",
      idempotencyKey: "plan365:v1:C002",
      status: "failed",
      errorMessage: "x",
    });
    m.jobUpdateMany.mockResolvedValue({ count: 0 });
    expect((await remettreJobEnJeu("j1")).ok).toBe(false);
  });

  it("un sujet périmé : ajouté une fois à la liste ; un identifiant inconnu est refusé", async () => {
    m.cfgFind.mockResolvedValue({ value: { ids: ["C001"] } });
    m.cfgUpsert.mockResolvedValue({});
    expect((await remettrePerimeEnJeu("C002")).ok).toBe(true);
    expect(m.cfgUpsert.mock.calls[0]![0].update.value).toEqual({ ids: ["C001", "C002"] });
    m.cfgUpsert.mockClear();
    expect((await remettrePerimeEnJeu("C001")).ok).toBe(true);
    expect(m.cfgUpsert).not.toHaveBeenCalled();
    expect((await remettrePerimeEnJeu("ZZZ")).ok).toBe(false);
  });
});
