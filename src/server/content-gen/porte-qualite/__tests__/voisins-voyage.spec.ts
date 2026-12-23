import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queryRawUnsafe, findMany, embedVoyage, embedOpenai } = vi.hoisted(() => ({
  queryRawUnsafe: vi.fn(),
  findMany: vi.fn(async () => []),
  embedVoyage: vi.fn(),
  embedOpenai: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRawUnsafe: (...a: unknown[]) => queryRawUnsafe(...a),
    contentGenJob: { findMany },
    fAQ: { findMany: async () => [] },
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("../../dedup/voyage-embedder", () => ({
  embedVoyage: (...a: unknown[]) => embedVoyage(...a),
  VOYAGE_EMBEDDING_DIMENSION: 3,
}));
vi.mock("../../dedup/openai-embedder", () => ({
  embed: (...a: unknown[]) => embedOpenai(...a),
  buildEmbeddingInput: () => "x",
  OPENAI_EMBEDDING_DIMENSION: 3,
}));

import { portsContexteReel } from "../../porte-qualite-contexte-reel-io";

const contenu = {
  contentType: "blog_from_title",
  titre: "T",
  metaDescription: "m",
  corpsHtml: "<p>corps</p>",
  directAnswer: null,
  keyTakeaway: null,
  champsSupplementaires: {},
  auteur: null,
  datePublished: null,
  dateModified: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.CONTENT_EMBEDDING_PROVIDER;
  embedVoyage.mockResolvedValue({ embedding: [1, 0, 0], tokensUsed: 3 });
  queryRawUnsafe.mockImplementation(async (sql: string) =>
    sql.includes("count(*)") ? [{ n: 0 }] : [{ id: "a1", similarity: 0.5 }],
  );
});
afterEach(() => delete process.env.CONTENT_EMBEDDING_PROVIDER);

describe("B06 : la comparaison sémantique utilise Voyage, jamais OpenAI", () => {
  it("par défaut (aucune variable) : Voyage et colonne embedding_voyage", async () => {
    const v = await portsContexteReel().voisins(contenu as never, "j1");
    expect(v[0]).toMatchObject({ id: "a1", cosinus: 0.5 });
    expect(embedVoyage).toHaveBeenCalled();
    expect(embedOpenai).not.toHaveBeenCalled();
    for (const [sql] of queryRawUnsafe.mock.calls)
      expect(String(sql)).toContain("embedding_voyage");
  });

  it("même avec CONTENT_EMBEDDING_PROVIDER=openai, la porte reste sur Voyage", async () => {
    process.env.CONTENT_EMBEDDING_PROVIDER = "openai";
    await portsContexteReel().voisins(contenu as never, "j1");
    expect(embedOpenai).not.toHaveBeenCalled();
    expect(embedVoyage).toHaveBeenCalled();
  });

  it("Voyage indisponible : lève « embedding Voyage indisponible » (jamais « aucun voisin »)", async () => {
    embedVoyage.mockResolvedValue(null);
    await expect(portsContexteReel().voisins(contenu as never, "j1")).rejects.toThrow(
      "embedding Voyage indisponible",
    );
  });

  it("article publié sans vecteur Voyage : corpus incomplet, la porte reste « indisponible »", async () => {
    queryRawUnsafe.mockImplementation(async () => [{ n: 4 }]);
    await expect(portsContexteReel().voisins(contenu as never, "j1")).rejects.toThrow(
      "sans vecteur",
    );
  });
});
