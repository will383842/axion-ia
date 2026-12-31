/**
 * Délai maximal dépassé : les réessais internes des SDK (vrais SDK, `fetch` simulé) n'envoient plus
 * rien, et une réservation sur laquelle rien n'est parti est rendue.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  solder: vi.fn(async (_id: string, _cout: number) => undefined),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("../anthropic-credit-alert", () => ({ alerterCleAnthropic: vi.fn() }));
vi.mock("../blog-claude-ledger", () => ({ solderReservation: h.solder }));
vi.mock("../../lib/config-reader", () => ({
  readProviderConfig: async (k: string) => ({
    enabled: true,
    model: k === "openai" ? "gpt-4o" : "claude-sonnet-5-5",
  }),
}));
vi.mock("../../lib/cost-tracker", () => ({
  assertCostCapAvailable: vi.fn(),
  erreurSiCoupeParPlafond: vi.fn(),
  releaseCostReservation: vi.fn(),
  reserveCostCap: vi.fn(async () => 0),
  trackCost: vi.fn(),
}));
vi.mock("../plafond-job", () => ({
  exigerReservationSiPlafonne: vi.fn(),
  ESTIMATION_APPEL_JOB_USD: { openai: 0.5 },
  avecReservationJob: (_j: unknown, _p: unknown, _e: unknown, appel: () => unknown) => appel(),
}));

import { contexteJob } from "@/server/queue/lib/signal-job";
import { __simulerNouveauProcessusCles, anthropicProvider } from "../anthropic";
import { openaiProvider } from "../openai";

const REQ = {
  role: "text" as const,
  systemPrompt: "s",
  userPrompt: "u",
  maxTokens: 100,
  jobId: "j",
  contentType: "blog_article",
};
const ENV = { ...process.env };
let controller: AbortController;
const envoi = vi.fn<(...a: unknown[]) => Promise<Response>>();
const executer = <T>(travail: () => Promise<T>) =>
  contexteJob.run({ jobId: "j", controller, delaiMs: 1 }, travail);
const refus = (status: number) =>
  new Response('{"error":{"message":"x"}}', { status, headers: { "retry-after-ms": "1" } });

beforeEach(() => {
  __simulerNouveauProcessusCles();
  controller = new AbortController();
  h.solder.mockClear();
  envoi.mockReset();
  vi.stubGlobal("fetch", envoi);
  process.env["ANTHROPIC_API_KEY"] = "sk-test-1";
  process.env["OPENAI_API_KEY"] = "sk-test-o";
  delete process.env["ANTHROPIC_API_KEY_2"];
  delete process.env["ANTHROPIC_API_KEY_3"];
});
afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...ENV };
});

describe.each([
  ["anthropic", anthropicProvider],
  ["openai", openaiProvider],
])("%s : arrêt pendant le premier envoi", (_nom, fournisseur) => {
  it.each([
    ["réponse 429", async () => refus(429)],
    [
      "panne réseau",
      async () => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("%s : aucun envoi après, erreur d'arrêt telle quelle", async (_cas, reponse) => {
    envoi.mockImplementation(async () => {
      controller.abort();
      return reponse();
    });
    await expect(executer(() => fournisseur.generate(REQ))).rejects.toMatchObject({
      name: "JobAnnuleError",
    });
    expect(envoi).toHaveBeenCalledTimes(1);
  });
});

describe("anthropic : réservation", () => {
  const reserve = { ...REQ, reservationId: "L1" };

  it("un envoi parti avant l'arrêt : la réservation n'est pas rendue", async () => {
    envoi.mockImplementation(async () => {
      controller.abort();
      return refus(429);
    });
    await expect(executer(() => anthropicProvider.generate(reserve))).rejects.toMatchObject({
      name: "JobAnnuleError",
    });
    expect(h.solder).not.toHaveBeenCalled();
  });

  it("arrêt avant tout envoi : réservation soldée à 0", async () => {
    controller.abort();
    await expect(executer(() => anthropicProvider.generate(reserve))).rejects.toMatchObject({
      name: "JobAnnuleError",
    });
    expect(envoi).not.toHaveBeenCalled();
    expect(h.solder).toHaveBeenCalledWith("L1", 0, { input: 0, output: 0 });
  });

  it("deux clés : arrêt pendant le refus de la première, la seconde n'envoie rien", async () => {
    process.env["ANTHROPIC_API_KEY_2"] = "sk-test-2";
    envoi.mockImplementation(async () => {
      controller.abort();
      return refus(401);
    });
    await expect(executer(() => anthropicProvider.generate(REQ))).rejects.toMatchObject({
      name: "JobAnnuleError",
    });
    expect(envoi).toHaveBeenCalledTimes(1);
  });
});
