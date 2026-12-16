/**
 * Audit CG-complétude, constats 6 et 10 — le compteur de plafond.
 *
 * 6. `currentMonthSpentUsd` est en Decimal(10,2) : un coût < 0,005 $ s'arrondissait
 *    à 0. On arrondit au centime SUPÉRIEUR (sans migration), et la réservation du
 *    coût est un UPDATE conditionnel atomique, pas « lire puis dépenser ».
 * 10. Sans ligne ProviderConfig en production, ou avec un plafond à 0 (hors
 *    Unsplash), le plafond ne s'ouvre plus en silence : l'appel est refusé.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUniqueMock, txUpdateMock, txLedgerMock, executeRawMock, upsertMock } = vi.hoisted(
  () => ({
    findUniqueMock: vi.fn(),
    txUpdateMock: vi.fn(),
    txLedgerMock: vi.fn(),
    executeRawMock: vi.fn(),
    upsertMock: vi.fn(),
  }),
);

vi.mock("@/lib/prisma", () => {
  const tx = {
    costLedger: { create: txLedgerMock },
    providerConfig: { update: txUpdateMock },
  };
  return {
    prisma: {
      providerConfig: {
        findUnique: findUniqueMock,
        update: txUpdateMock,
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
      contentGenConfig: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: upsertMock,
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      contentGenJob: { count: vi.fn().mockResolvedValue(0) },
      $executeRaw: executeRawMock,
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));

import {
  assertCostCapAvailable,
  releaseCostReservation,
  reserveCostCap,
  trackCost,
} from "../cost-tracker";

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  txLedgerMock.mockResolvedValue({ id: "l" });
  txUpdateMock.mockResolvedValue({});
  upsertMock.mockResolvedValue({});
});

const incrementDe = () =>
  (txUpdateMock.mock.calls[0]?.[0] as { data: { currentMonthSpentUsd: { increment: number } } })
    .data.currentMonthSpentUsd.increment;

describe("constat 6 — arrondi au centime supérieur", () => {
  it("un appel à 0,0006 $ ajoute 0,01 $ au compteur, pas 0", async () => {
    await trackCost({
      provider: "openai",
      model: "gpt-4o-mini",
      tokensInput: 1,
      tokensOutput: 1,
      costUsd: 0.0006,
    });
    expect(incrementDe()).toBe(0.01);
  });

  it("le grand livre garde le coût exact", async () => {
    await trackCost({
      provider: "openai",
      model: "gpt-4o-mini",
      tokensInput: 1,
      tokensOutput: 1,
      costUsd: 0.0006,
    });
    expect((txLedgerMock.mock.calls[0]?.[0] as { data: { costUsd: number } }).data.costUsd).toBe(
      0.0006,
    );
  });

  it("un coût nul reste nul, un coût rond ne grimpe pas d'un centime", async () => {
    await trackCost({
      provider: "openai",
      model: "m",
      tokensInput: 0,
      tokensOutput: 0,
      costUsd: 0,
    });
    expect(incrementDe()).toBe(0);
    txUpdateMock.mockClear();
    await trackCost({
      provider: "openai",
      model: "m",
      tokensInput: 0,
      tokensOutput: 0,
      costUsd: 0.12,
    });
    expect(incrementDe()).toBe(0.12);
  });

  it("avec une réservation, on solde la différence (peut être négative)", async () => {
    await trackCost({
      provider: "openai",
      model: "m",
      tokensInput: 1,
      tokensOutput: 1,
      costUsd: 0.0006,
      reservedUsd: 0.1,
    });
    expect(incrementDe()).toBeCloseTo(-0.09, 6);
  });
});

describe("constat 6 — réservation atomique", () => {
  it("réserve par UPDATE conditionnel et rend le montant réservé", async () => {
    findUniqueMock.mockResolvedValue({
      monthlyCapUsd: 200,
      currentMonthSpentUsd: 10,
      enabled: true,
    });
    executeRawMock.mockResolvedValue(1);
    expect(await reserveCostCap("openai", 0.1)).toBe(0.1);
    expect(executeRawMock).toHaveBeenCalledTimes(1);
  });

  it("refuse (cost_cap_reached, non retryable) quand l'UPDATE conditionnel ne touche aucune ligne", async () => {
    findUniqueMock.mockResolvedValue({
      monthlyCapUsd: 200,
      currentMonthSpentUsd: 199.95,
      enabled: true,
    });
    executeRawMock.mockResolvedValue(0);
    await expect(reserveCostCap("openai", 0.1)).rejects.toMatchObject({
      code: "cost_cap_reached",
      retryable: false,
    });
  });

  it("libère la réservation en rendant le montant au compteur", async () => {
    executeRawMock.mockResolvedValue(1);
    await releaseCostReservation("openai", 0.1);
    expect(executeRawMock).toHaveBeenCalledTimes(1);
  });
});

describe("constat 10 — configuration manquante", () => {
  it("production non stub : sans ligne ProviderConfig, l'appel est refusé", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.interne:5432/x");
    findUniqueMock.mockResolvedValue(null);
    await expect(assertCostCapAvailable("openai", 0.1)).rejects.toMatchObject({ retryable: false });
  });

  it("hors production : sans ligne, on laisse passer (build, tests)", async () => {
    findUniqueMock.mockResolvedValue(null);
    await expect(assertCostCapAvailable("openai", 0.1)).resolves.toBeUndefined();
  });

  it("plafond à 0 hors Unsplash : refusé, pas « illimité »", async () => {
    findUniqueMock.mockResolvedValue({ monthlyCapUsd: 0, currentMonthSpentUsd: 0, enabled: true });
    await expect(assertCostCapAvailable("openai", 0.1)).rejects.toMatchObject({ retryable: false });
  });

  it("plafond à 0 pour Unsplash : gratuit, accepté", async () => {
    findUniqueMock.mockResolvedValue({ monthlyCapUsd: 0, currentMonthSpentUsd: 0, enabled: true });
    await expect(assertCostCapAvailable("unsplash", 0)).resolves.toBeUndefined();
  });
});
