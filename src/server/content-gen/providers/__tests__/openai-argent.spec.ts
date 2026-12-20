/**
 * Audit CG-complétude, constats 1 et 10 — le chemin de texte OpenAI.
 *
 * 1. Une relance ne doit pas coller le texte partiel du 1er essai au texte du 2e,
 *    et un essai qui a ouvert le flux est facturé : il doit être compté.
 * 10. Un modèle sans prix connu est refusé AVANT l'appel ; `gpt-4.1-mini` coûte
 *    0,40 / 1,60 $ par million de jetons, pas le prix de `gpt-4o-mini`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createMock, trackCostMock, assertCapMock, reserveMock, releaseMock, retryOptsSeen } =
  vi.hoisted(() => ({
    createMock: vi.fn(),
    trackCostMock: vi.fn(),
    assertCapMock: vi.fn(),
    reserveMock: vi.fn(),
    releaseMock: vi.fn(),
    retryOptsSeen: [] as Array<{ maxAttempts?: number } | undefined>,
  }));

// Le plafond de coût par job lit la base : hors sujet ici (testés dans plafond-cout-job.spec.ts).
vi.mock("../plafond-job", async (orig) => ({
  ...(await orig<typeof import("../plafond-job")>()),
  exigerReservationSiPlafonne: vi.fn(async () => undefined),
  avecReservationJob: async (
    _j: unknown,
    _p: unknown,
    _e: unknown,
    appel: () => Promise<unknown>,
  ) => appel(),
}));
vi.mock("openai", () => {
  class APIError extends Error {
    status: number | undefined;
    code: string | undefined;
  }
  class APIConnectionError extends APIError {}
  class APIConnectionTimeoutError extends APIConnectionError {}
  class OpenAI {
    static APIError = APIError;
    static APIConnectionError = APIConnectionError;
    static APIConnectionTimeoutError = APIConnectionTimeoutError;
    chat = { completions: { create: createMock } };
  }
  return { default: OpenAI };
});

vi.mock("../../lib/retry", () => ({
  // Rejoue sans attendre, dans la limite de `maxAttempts` (3 par défaut).
  withRetry: async (fn: () => Promise<unknown>, opts?: { maxAttempts?: number }) => {
    retryOptsSeen.push(opts);
    const max = opts?.maxAttempts ?? 3;
    let last: unknown;
    for (let i = 1; i <= max; i++) {
      try {
        return await fn();
      } catch (e) {
        last = e;
        if ((e as { retryable?: boolean }).retryable === false) throw e;
      }
    }
    throw last;
  },
}));

vi.mock("../../lib/cost-tracker", () => ({
  assertCostCapAvailable: assertCapMock,
  trackCost: trackCostMock,
  reserveCostCap: reserveMock,
  releaseCostReservation: releaseMock,
}));

vi.mock("../../lib/config-reader", () => ({
  readProviderConfig: async () => ({
    model: "gpt-4o",
    enabled: true,
    monthlyCapUsd: 200,
    fromDb: true,
  }),
}));

import OpenAI from "openai";
import { openaiProvider } from "../openai";

function flux(parts: Array<Record<string, unknown>>, failAfter?: Error) {
  return (async function* () {
    for (const p of parts) yield p;
    if (failAfter) throw failAfter;
  })();
}
const delta = (t: string) => ({ choices: [{ delta: { content: t }, finish_reason: null }] });
const usage = (i: number, o: number) => ({
  choices: [],
  usage: { prompt_tokens: i, completion_tokens: o },
});

/** Un 5xx OpenAI : `down`, retryable. */
function erreur5xx(): Error {
  const e = new (
    OpenAI as unknown as { APIError: new (m: string) => Error & { status?: number } }
  ).APIError("reset");
  e.status = 502;
  return e;
}

const req = {
  jobId: "job-test",
  contentType: "blog_article",
  role: "text" as const,
  systemPrompt: "sys",
  userPrompt: "u".repeat(400),
  maxTokens: 4000,
};

beforeEach(() => {
  vi.clearAllMocks();
  createMock.mockReset();
  retryOptsSeen.length = 0;
  vi.stubEnv("OPENAI_API_KEY", "sk-test");
  assertCapMock.mockResolvedValue(undefined);
  trackCostMock.mockResolvedValue(undefined);
  reserveMock.mockResolvedValue(0.1);
  releaseMock.mockResolvedValue(undefined);
});

describe("constat 1 — relance OpenAI", () => {
  it("ne colle pas le texte partiel du 1er essai au texte complet du 2e", async () => {
    const coupure = erreur5xx();
    createMock
      .mockResolvedValueOnce(flux([delta("Début coupé ")], coupure))
      .mockResolvedValueOnce(flux([delta("Texte complet."), usage(100, 50)]));
    const res = await openaiProvider.generate({ ...req, maxTokens: 500 });
    expect(res.output).toBe("Texte complet.");
    expect(res.tokensInput).toBe(100);
    expect(res.tokensOutput).toBe(50);
  });

  it("compte l'essai perdu : chaque essai qui a ouvert le flux est suivi", async () => {
    const coupure = erreur5xx();
    createMock
      .mockResolvedValueOnce(flux([delta("Début coupé ")], coupure))
      .mockResolvedValueOnce(flux([delta("Texte complet."), usage(100, 50)]));
    await openaiProvider.generate({ ...req, maxTokens: 500 });
    expect(trackCostMock).toHaveBeenCalledTimes(2);
    const premier = trackCostMock.mock.calls[0]?.[0] as { costUsd: number; tokensInput: number };
    // Pas d'usage rendu : repli sur prompt estimé + max_tokens (> 0, jamais 0).
    expect(premier.costUsd).toBeGreaterThan(0);
    expect(premier.tokensInput).toBeGreaterThan(0);
  });

  it("compte aussi un essai qui finit sur une sortie vide", async () => {
    createMock.mockResolvedValue(flux([usage(10, 0)]));
    await expect(openaiProvider.generate({ ...req, maxTokens: 500 })).rejects.toThrow();
    expect(trackCostMock).toHaveBeenCalled();
  });

  it("longue génération : erreur AVANT l'ouverture du flux → relancée en interne", async () => {
    createMock
      .mockRejectedValueOnce(erreur5xx())
      .mockResolvedValueOnce(flux([delta("ok"), usage(1, 1)]));
    const res = await openaiProvider.generate({ ...req, maxTokens: 8000 });
    expect(res.output).toBe("ok");
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it("longue génération : flux ouvert puis coupé → pas rejouée (essai facturé), erreur relançable", async () => {
    createMock.mockResolvedValue(flux([delta("début")], erreur5xx()));
    await expect(openaiProvider.generate({ ...req, maxTokens: 8000 })).rejects.toMatchObject({
      retryable: true,
    });
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(trackCostMock).toHaveBeenCalledTimes(1);
  });

  it("clé absente : aucune réservation n'est posée", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    await expect(openaiProvider.generate({ ...req, maxTokens: 500 })).rejects.toThrow();
    expect(reserveMock).not.toHaveBeenCalled();
  });
});

describe("constat 10 — prix des modèles", () => {
  it("gpt-4.1-mini est compté 0,40 / 1,60 $ par million", async () => {
    createMock.mockResolvedValueOnce(flux([delta("ok"), usage(1_000_000, 1_000_000)]));
    const res = await openaiProvider.generate({ ...req, model: "gpt-4.1-mini", maxTokens: 500 });
    expect(res.costUsd).toBeCloseTo(2.0, 6);
  });

  it("refuse un modèle sans prix connu AVANT tout appel payant", async () => {
    await expect(
      openaiProvider.generate({ ...req, model: "gpt-9-inconnu", maxTokens: 500 }),
    ).rejects.toMatchObject({ retryable: false });
    expect(createMock).not.toHaveBeenCalled();
    expect(assertCapMock).not.toHaveBeenCalled();
  });
});
