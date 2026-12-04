import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const transaction = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (...a: unknown[]) => transaction(...a) },
}));
vi.mock("../_auth", () => ({ requireAdmin: async () => ({ userId: "u1" }) }));

import { annulerModificationSeo } from "../pilotage-annuler";

describe("annulerModificationSeo : interrupteur CONTENT_PILOTAGE_SEO", () => {
  beforeEach(() => transaction.mockReset());
  afterEach(() => vi.unstubAllEnvs());

  it("éteint : refuse « eteint » sans ouvrir de transaction (rien d'écrit)", async () => {
    vi.stubEnv("CONTENT_PILOTAGE_SEO", "false");
    expect(await annulerModificationSeo("m1")).toEqual({ ok: false, motif: "eteint" });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("allumé : passe par la transaction", async () => {
    vi.stubEnv("CONTENT_PILOTAGE_SEO", "true");
    transaction.mockResolvedValue({ ok: true, cheminsARevalider: ["/fr/blog/x"] });
    expect(await annulerModificationSeo("m1")).toEqual({
      ok: true,
      cheminsARevalider: ["/fr/blog/x"],
    });
  });
});
