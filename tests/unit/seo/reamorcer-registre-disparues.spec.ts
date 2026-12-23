/** Script de réamorçage du registre des URL sorties du plan : sans `--confirmer`, il n'écrit rien. */
import { describe, expect, it, vi } from "vitest";
import { lancerReamorcage } from "../../../scripts/seo/reamorcer-registre-disparues";

function faux() {
  const contentGenConfig = {
    findUnique: vi.fn(async () => ({ value: { version: 1, dernierTotal: 100, disparues: {} } })),
    upsert: vi.fn(async () => ({})),
  };
  return { prisma: { contentGenConfig } as never, contentGenConfig };
}

describe("reamorcer-registre-disparues", () => {
  it("à blanc par défaut : dit la référence actuelle et n'écrit rien", async () => {
    const f = faux();
    const texte = await lancerReamorcage(f.prisma, []);
    expect(texte).toContain("100");
    expect(texte).toContain("--confirmer");
    expect(f.contentGenConfig.upsert).not.toHaveBeenCalled();
  });

  it("avec --confirmer : remet la référence à zéro", async () => {
    const f = faux();
    await lancerReamorcage(f.prisma, ["--confirmer"]);
    expect(f.contentGenConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { value: expect.objectContaining({ dernierTotal: 0 }) },
      }),
    );
  });
});
