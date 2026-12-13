import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  purge: vi.fn(async (_chemins: string[], ..._reste: unknown[]) => ({
    cheminsRevalides: [],
    urlsPurgees: [],
    edgeConfigure: false,
    urlsEcartees: 0,
  })),
}));

vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath, revalidateTag: m.revalidateTag }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: m.purge }));
vi.mock("../hubs-type-lecture", () => ({ cheminsHubDuMembre: async () => ["/fr/equipe/hub-x"] }));

import { revaliderFicheEquipe } from "../revalider";

describe("revaliderFicheEquipe : étiquette de la carte (G7)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("expire `carte-collaborateurs` et garde les purges de chemins", async () => {
    await revaliderFicheEquipe("alice");
    expect(m.revalidateTag).toHaveBeenCalledWith("carte-collaborateurs", { expire: 0 });
    const chemins = m.purge.mock.calls[0]![0];
    expect(chemins).toEqual(
      expect.arrayContaining(["/fr/equipe/alice", "/fr/equipe", "/fr/equipe/hub-x"]),
    );
  });

  it("purge les chemins même si l'expiration de l'étiquette échoue", async () => {
    m.revalidateTag.mockImplementationOnce(() => {
      throw new Error("hors contexte Next");
    });
    await revaliderFicheEquipe("alice");
    expect(m.purge).toHaveBeenCalledTimes(1);
  });
});

describe("publication ET retrait passent par revaliderFicheEquipe", () => {
  it("publier.ts et retrait.ts l'appellent", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["src/server/equipe/publier.ts", "src/server/equipe/retrait/retrait.ts"]) {
      expect(readFileSync(f, "utf8")).toMatch(/revaliderFicheEquipe\(/);
    }
  });
});
