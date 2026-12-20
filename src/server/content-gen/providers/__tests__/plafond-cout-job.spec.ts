import { beforeEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: (...a: unknown[]) => queryRaw(...a) } }));

import { ProviderError } from "../IProvider";
import { verifierPlafondCoutJob } from "../plafond-job";

beforeEach(() => {
  queryRaw.mockReset();
});

describe("plafond de coût par job (jobs de campagne : 3 $)", () => {
  it("un job qui dépasserait 3 $ est refusé, quel que soit le fournisseur", async () => {
    queryRaw.mockResolvedValue([{ plafond: "3", total: 3.2 }]);
    for (const fournisseur of ["anthropic", "openai", "perplexity"] as const) {
      await expect(verifierPlafondCoutJob("job-1", fournisseur)).rejects.toMatchObject({
        name: "ProviderError",
        code: "cost_cap_reached",
        retryable: false,
        provider: fournisseur,
      });
    }
  });

  it("atteindre exactement le plafond suffit à refuser", async () => {
    queryRaw.mockResolvedValue([{ plafond: "3", total: 3 }]);
    await expect(verifierPlafondCoutJob("job-1", "openai")).rejects.toBeInstanceOf(ProviderError);
  });

  it("sous le plafond : l'appel passe", async () => {
    queryRaw.mockResolvedValue([{ plafond: "3", total: 1.4 }]);
    await expect(verifierPlafondCoutJob("job-1", "openai")).resolves.toBeUndefined();
  });

  it("job sans plafond, job inconnu ou sans jobId : aucun effet", async () => {
    queryRaw.mockResolvedValue([{ plafond: null, total: 99 }]);
    await expect(verifierPlafondCoutJob("job-2", "openai")).resolves.toBeUndefined();
    queryRaw.mockResolvedValue([]);
    await expect(verifierPlafondCoutJob("job-3", "openai")).resolves.toBeUndefined();
    await expect(verifierPlafondCoutJob(undefined, "openai")).resolves.toBeUndefined();
  });

  it("plafond illisible : refus (jamais « pas de limite »)", async () => {
    queryRaw.mockResolvedValue([{ plafond: "abc", total: 0 }]);
    await expect(verifierPlafondCoutJob("job-4", "anthropic")).rejects.toMatchObject({
      code: "cost_cap_reached",
    });
  });

  it("base qui répond mal : l'erreur remonte, l'appel n'a pas lieu", async () => {
    queryRaw.mockRejectedValue(new Error("base indisponible"));
    await expect(verifierPlafondCoutJob("job-5", "openai")).rejects.toThrow("base indisponible");
  });
});
