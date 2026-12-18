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

import { portsContexteReel, VARIABLE_FAQ_DESACTIVEE } from "../../porte-qualite-contexte-reel-io";
import { ID_FAQ_NON_COMPAREE } from "../criteres/unicite";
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

describe("B06 : voisins de la FAQ publiée (sans migration)", () => {
  it("une question de la FAQ proche du brouillon revient comme voisin publié de type faq", async () => {
    faqFind.mockResolvedValue(faq(3));
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    const proche = v.find((x) => x.type === "faq");
    expect(proche).toMatchObject({ id: "f0", etat: "publie", url: "/fr/faq/q-0" });
    expect(proche!.cosinus).toBeCloseTo(1);
    expect(faqFind.mock.calls[0]![0].where).toEqual({ status: "published" });
  });

  it("les questions sont vectorisées en UN lot, puis servies par le cache à l'appel suivant", async () => {
    faqFind.mockResolvedValue(faq(40));
    await portsContexteReel().voisins(contenu as never, "cur");
    expect(embedVoyageBatch).toHaveBeenCalledTimes(1);
    expect(embedVoyageBatch.mock.calls[0]![0]).toHaveLength(40);
    await portsContexteReel().voisins(contenu as never, "cur");
    expect(embedVoyageBatch).toHaveBeenCalledTimes(1);
  });

  it("un lot Voyage en échec : B06 garde les articles, la FAQ est signalée « non comparée »", async () => {
    faqFind.mockResolvedValue(faq(3));
    embedVoyageBatch.mockResolvedValue({ ok: false, reason: "rate_limited" });
    queryRawUnsafe.mockImplementation(async (sql: string) =>
      sql.includes("count(*)") ? [{ n: 0 }] : [{ id: "a1", similarity: 0.5 }],
    );
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    expect(v.filter((x) => x.type === "faq")).toEqual([
      { id: ID_FAQ_NON_COMPAREE, type: "faq", url: null, etat: "publie", cosinus: 0 },
    ]);
    expect(v.filter((x) => x.type === "article").map((x) => x.id)).toEqual(["a1"]);
  });

  it("lecture de la FAQ en échec : FAQ « non comparée », le reste de B06 survit", async () => {
    faqFind.mockRejectedValue(new Error("base"));
    queryRawUnsafe.mockImplementation(async (sql: string) =>
      sql.includes("count(*)") ? [{ n: 0 }] : [{ id: "a1", similarity: 0.5 }],
    );
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    expect(v.filter((x) => x.type === "faq")).toEqual([
      { id: ID_FAQ_NON_COMPAREE, type: "faq", url: null, etat: "publie", cosinus: 0 },
    ]);
    expect(v.filter((x) => x.type === "article").map((x) => x.id)).toEqual(["a1"]);
  });

  it("interrupteur CONTENT_PORTE_B06_FAQ_DESACTIVEE : exactement « true » coupe la FAQ, rien d'autre", async () => {
    faqFind.mockResolvedValue(faq(3));
    vi.stubEnv(VARIABLE_FAQ_DESACTIVEE, "TRUE");
    expect(
      (await portsContexteReel().voisins(contenu as never, "cur")).some((x) => x.type === "faq"),
    ).toBe(true);
    vi.stubEnv(VARIABLE_FAQ_DESACTIVEE, "true");
    __viderCacheVecteursFile();
    embedVoyageBatch.mockClear();
    faqFind.mockClear();
    const alerte = vi.spyOn(console, "warn").mockImplementation(() => {});
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    // Jamais silencieux : un journal explicite dit que la FAQ n'est pas comparée.
    expect(alerte.mock.calls.some((c) => String(c[0]).includes("b06_faq_desactivee"))).toBe(true);
    alerte.mockRestore();
    expect(v.some((x) => x.type === "faq")).toBe(false);
    expect(faqFind).not.toHaveBeenCalled();
    expect(embedVoyageBatch).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("variable absente : la FAQ est comparée (comportement actuel)", async () => {
    vi.unstubAllEnvs();
    faqFind.mockResolvedValue(faq(2));
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    expect(v.filter((x) => x.type === "faq").length).toBeGreaterThan(0);
  });

  it("aucune FAQ publiée : aucun voisin FAQ, aucun appel de lot", async () => {
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    expect(v.filter((x) => x.type === "faq")).toHaveLength(0);
    expect(embedVoyageBatch).not.toHaveBeenCalled();
  });
});
