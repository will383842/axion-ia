// @vitest-environment node
//
// Le rattrapage de la clé de personne ne doit jamais traiter une adresse remplacée par l'effacement.
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ecrire: vi.fn(async () => ({ count: 1 })),
  fin: vi.fn(async () => {}),
  lignes: [
    { id: "1", contactEmail: "erased:0123456789abcdef@erased.local" },
    { id: "2", contactEmail: "camille@exemple.example" },
  ],
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: {
      count: async () => h.lignes.length,
      findMany: vi.fn().mockResolvedValueOnce(h.lignes).mockResolvedValue([]),
      updateMany: h.ecrire,
    },
    $disconnect: h.fin,
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (v: string) => `h:${v}` }));

describe("rattrapage de la clé de personne", () => {
  it("saute les lignes « erased: » et rattrape les autres", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const argv = process.argv;
    process.argv = [...argv, "--appliquer"];
    try {
      await import("../../../scripts/backfill-cle-personne-submissions");
      await vi.waitFor(() => expect(h.fin).toHaveBeenCalled());
    } finally {
      process.argv = argv;
    }
    expect(h.ecrire.mock.calls).toEqual([
      [
        {
          where: { id: "2", contactEmailHash: null, contactEmail: "camille@exemple.example" },
          data: { contactEmailHash: "h:camille@exemple.example" },
        },
      ],
    ]);
  });
});
