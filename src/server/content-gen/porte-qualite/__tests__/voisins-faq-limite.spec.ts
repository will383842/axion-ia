import { beforeEach, describe, expect, it, vi } from "vitest";

const { queryRawUnsafe, jobsFind, faqFind, embedVoyage, embedVoyageBatch } = vi.hoisted(() => ({
  queryRawUnsafe: vi.fn(),
  jobsFind: vi.fn(),
  faqFind: vi.fn(),
  embedVoyage: vi.fn(),
  embedVoyageBatch: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRawUnsafe: (...a: unknown[]) => queryRawUnsafe(...a),
    contentGenJob: { findMany: (...a: unknown[]) => jobsFind(...a) },
    fAQ: { findMany: (...a: unknown[]) => faqFind(...a) },
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("../../dedup/voyage-embedder", () => ({
  embedVoyage: (...a: unknown[]) => embedVoyage(...a),
  embedVoyageBatch: (...a: unknown[]) => embedVoyageBatch(...a),
  VOYAGE_EMBEDDING_DIMENSION: 3,
}));

import { portsContexteReel } from "../../porte-qualite-contexte-reel-io";
import { __viderCacheVecteursFile } from "../../vecteurs-file";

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

const faq = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `f${i}`,
    slug: `q-${i}`,
    questionFr: `Question ${i} ?`,
    answerFr: `<p>Réponse ${i}</p>`,
  }));

beforeEach(() => {
  vi.clearAllMocks();
  __viderCacheVecteursFile();
  embedVoyage.mockResolvedValue({ embedding: [1, 0, 0], tokensUsed: 3 });
  embedVoyageBatch.mockImplementation(async (t: string[]) => ({
    ok: true,
    embeddings: t.map((_, i) => (i === 0 ? [1, 0, 0] : [0, 1, 0])),
    tokensUsed: 1,
    model: "m",
  }));
  queryRawUnsafe.mockImplementation(async (sql: string) =>
    sql.includes("count(*)") ? [{ n: 0 }] : [],
  );
  jobsFind.mockResolvedValue([]);
  faqFind.mockResolvedValue([]);
});

import { TAILLE_LOT } from "../../vecteurs-file";
import { FAQ_MAX, FILE_MAX } from "../../porte-qualite-contexte-reel-io";
import { CACHE_MAX } from "../../vecteurs-file";

describe("B06 : FAQ publiée au-delà de la borne", () => {
  it("plus de FAQ_MAX questions publiées : la source lève (indisponible), jamais ok", async () => {
    faqFind.mockResolvedValue(faq(FAQ_MAX + 1));
    const r = await portsContexteReel().voisins(contenu as never, "cur");
    // La FAQ n'étant qu'une alerte, B06 garde les articles et la file : preuve « non comparée ».
    expect(r.some((v) => v.type === "faq" && v.id === "FAQ non comparée")).toBe(true);
    expect(embedVoyageBatch).not.toHaveBeenCalled();
  });
  it("exactement FAQ_MAX questions : comparées en entier", async () => {
    faqFind.mockResolvedValue(faq(FAQ_MAX));
    await expect(portsContexteReel().voisins(contenu as never, "cur")).resolves.toBeDefined();
    expect(embedVoyageBatch).toHaveBeenCalledTimes(Math.ceil(FAQ_MAX / TAILLE_LOT));
  });
  it("le cache de vecteurs tient au moins 2 × (FAQ_MAX + FILE_MAX)", () => {
    expect(FAQ_MAX).toBe(3000);
    expect(CACHE_MAX).toBeGreaterThanOrEqual(2 * (FAQ_MAX + FILE_MAX));
  });
});
