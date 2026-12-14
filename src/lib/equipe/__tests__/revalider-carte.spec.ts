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
vi.mock("../hubs-type-lecture", () => ({
  cheminsHubDuMembre: async () => ["/fr/equipe/hub-x"],
  cheminsFichesDuMemeType: async () => [],
}));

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
    expect(m.purge).toHaveBeenCalledTimes(2); // la fiche, puis la page de Williams
  });
});

// Publication et retrait appellent `revaliderFicheEquipe` : comportement vérifié par publier.spec.ts et retrait.spec.ts
// (appel réel simulé, arguments contrôlés), pas par une lecture du source.
