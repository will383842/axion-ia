import { describe, it, expect, vi, beforeEach } from "vitest";

const revalidatePathMock = vi.fn();
const revalidateTagMock = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePathMock(...a),
  revalidateTag: (...a: unknown[]) => revalidateTagMock(...a),
}));
vi.mock("../collaborateurs", () => ({
  listPublishedMembers: vi.fn(async () => [
    { category: "conseiller", departmentCode: "44", citySlug: "nantes", afficherVille: true },
  ]),
}));
vi.mock("../hubs-type-lecture", () => ({
  cheminsHubDeCategorie: vi.fn(async () => ["/fr/equipe/conseillers"]),
  cheminsHubDuMembre: vi.fn(async () => []),
}));

import { revaliderPagesEquipeApresMiseEnLigne } from "../revalider";

describe("revaliderPagesEquipeApresMiseEnLigne", () => {
  beforeEach(() => vi.clearAllMocks());

  it("revalide la liste, les hubs de type, les zones et expire la carte", async () => {
    const r = await revaliderPagesEquipeApresMiseEnLigne();
    const chemins = revalidatePathMock.mock.calls.map((c) => c[0]);
    expect(chemins).toContain("/fr/equipe");
    expect(chemins).toContain("/fr/equipe/conseillers");
    expect(chemins).toContain("/fr/implantations/pays-de-la-loire");
    expect(chemins).toContain("/fr/implantations/pays-de-la-loire/departement/44");
    // Départements limitrophes d'un département à moins de 3 collaborateurs : pas laissés vides.
    expect(chemins).toContain("/fr/implantations/pays-de-la-loire/departement/85");
    expect(new Set(chemins).size).toBe(chemins.length);
    expect(r.cheminsRevalides).toEqual(chemins);
    expect(revalidateTagMock).toHaveBeenCalledWith("carte-collaborateurs", expect.anything());
  });

  it("revalide les plans du site, EN DERNIER (le plafond de purge coupe la fin)", async () => {
    await revaliderPagesEquipeApresMiseEnLigne();
    const chemins = revalidatePathMock.mock.calls.map((c) => c[0]);
    expect(chemins.slice(-3)).toEqual([
      "/sitemap/pages.xml",
      "/sitemaps/images-equipe.xml",
      "/sitemap-index.xml",
    ]);
  });
});
