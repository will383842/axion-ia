/** Après le délai maximal : ni repli payant au routeur, ni appel Claude hors routeur. */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ anthropic: vi.fn(), openai: vi.fn(), alerte: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../anthropic", async (vrai) => ({
  ...(await vrai<Record<string, unknown>>()),
  anthropicProvider: { key: "anthropic", generate: h.anthropic },
}));
vi.mock("../openai", () => ({ openaiProvider: { key: "openai", generate: h.openai } }));
vi.mock("../quota-guard", () => ({
  recordPermanentProviderFailure: h.alerte,
  clearProviderFailureStreak: vi.fn(async () => undefined),
}));

import { appelerMessagesApi } from "@/server/content-gen/clients/claude-search";
import { executerAvecDelai } from "@/server/queue/lib/delai-job";
import { JobAnnuleError } from "@/server/queue/lib/signal-job";
import { generate } from "../provider-router";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("arrêt d'une exécution", () => {
  it("le routeur la laisse passer : ni repli sur un autre fournisseur, ni alerte", async () => {
    const arret = new JobAnnuleError("job-1");
    h.anthropic.mockRejectedValue(arret);
    await expect(
      generate({
        role: "text",
        systemPrompt: "s",
        userPrompt: "u",
        preferredProvider: "anthropic",
      } as never),
    ).rejects.toBe(arret);
    expect(h.openai).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("l'appel Claude direct est refusé avant le réseau", async () => {
    vi.useFakeTimers();
    const reseau = vi.fn();
    vi.stubGlobal("fetch", reseau);
    vi.stubEnv("ANTHROPIC_API_KEY", "cle-d-essai");
    let reveiller: () => void = () => undefined;
    const attente = new Promise<void>((ok) => (reveiller = ok));
    let tardif: Promise<unknown> = Promise.resolve();
    const a = executerAvecDelai(
      "job-1",
      1000,
      async () => {
        await attente;
        tardif = appelerMessagesApi({});
        tardif.catch(() => undefined);
      },
      async () => undefined,
    );
    a.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1001);
    reveiller();
    await vi.advanceTimersByTimeAsync(0);
    await expect(tardif).rejects.toBeInstanceOf(JobAnnuleError);
    expect(reseau).not.toHaveBeenCalled();
  });
});
