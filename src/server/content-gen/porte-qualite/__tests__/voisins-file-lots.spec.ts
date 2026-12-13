import { beforeEach, describe, expect, it, vi } from "vitest";

const { queryRawUnsafe, findMany, embedVoyage, embedVoyageBatch } = vi.hoisted(() => ({
  queryRawUnsafe: vi.fn(),
  findMany: vi.fn(),
  embedVoyage: vi.fn(),
  embedVoyageBatch: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRawUnsafe: (...a: unknown[]) => queryRawUnsafe(...a),
    contentGenJob: { findMany: (...a: unknown[]) => findMany(...a) },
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

const jobs = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `j${i}`,
    outputJsonRaw: { title: `Titre ${i}`, bodyHtml: `<p>texte ${i}</p>` },
  }));

beforeEach(() => {
  vi.clearAllMocks();
  __viderCacheVecteursFile();
  embedVoyage.mockResolvedValue({ embedding: [1, 0, 0], tokensUsed: 3 });
  embedVoyageBatch.mockImplementation(async (t: string[]) => ({
    ok: true,
    embeddings: t.map(() => [0, 1, 0]),
    tokensUsed: 1,
    model: "m",
  }));
  queryRawUnsafe.mockImplementation(async (sql: string) =>
    sql.includes("count(*)") ? [{ n: 0 }] : [],
  );
});

describe("B06 : file vectorisée par lots, comparaison complète", () => {
  it("80 contenus en file : 2 appels groupés (64 + 16) au lieu de 80, 80 voisins, aucun appel unitaire par contenu", async () => {
    findMany.mockResolvedValue(jobs(80));
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    expect(v.filter((x) => x.etat === "en_file")).toHaveLength(80);
    expect(embedVoyageBatch).toHaveBeenCalledTimes(2);
    expect(embedVoyageBatch.mock.calls.map((c) => (c[0] as string[]).length)).toEqual([64, 16]);
    expect(embedVoyage).toHaveBeenCalledTimes(1); // le brouillon seulement
  });

  it("le cache évite de revectoriser au passage suivant", async () => {
    findMany.mockResolvedValue(jobs(10));
    await portsContexteReel().voisins(contenu as never, "cur");
    await portsContexteReel().voisins(contenu as never, "cur");
    expect(embedVoyageBatch).toHaveBeenCalledTimes(1);
  });

  it("aucun échantillon ni exclusion : la requête n'a aucun filtre d'ancienneté ni de limite < borne", async () => {
    findMany.mockResolvedValue(jobs(3));
    await portsContexteReel().voisins(contenu as never, "cur");
    const arg = findMany.mock.calls[0]![0] as { where: Record<string, unknown>; take: number };
    expect(arg.where).not.toHaveProperty("createdAt");
    expect(arg.where).not.toHaveProperty("updatedAt");
    expect(arg.where.id).toEqual({ not: "cur" }); // le job en cours n'est pas son propre voisin
    expect(arg.take).toBe(301);
  });

  it("300 contenus : accepté (plusieurs lots)", async () => {
    findMany.mockResolvedValue(jobs(300));
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    expect(v.filter((x) => x.etat === "en_file")).toHaveLength(300);
  });

  it("301 contenus : indisponible, aucun appel Voyage de lot", async () => {
    findMany.mockResolvedValue(jobs(301));
    await expect(portsContexteReel().voisins(contenu as never, "cur")).rejects.toThrow(
      "plus de 300 contenus en file",
    );
    expect(embedVoyageBatch).not.toHaveBeenCalled();
  });

  it("un lot Voyage en échec : indisponible (jamais une file partielle)", async () => {
    findMany.mockResolvedValue(jobs(5));
    embedVoyageBatch.mockResolvedValue({ ok: false, reason: "rate_limited" });
    await expect(portsContexteReel().voisins(contenu as never, "cur")).rejects.toThrow(
      "indisponible",
    );
  });

  it("un vecteur manquant dans la réponse : indisponible", async () => {
    findMany.mockResolvedValue(jobs(5));
    embedVoyageBatch.mockResolvedValue({
      ok: true,
      embeddings: [[0, 1, 0]],
      tokensUsed: 1,
      model: "m",
    });
    await expect(portsContexteReel().voisins(contenu as never, "cur")).rejects.toThrow(
      "indisponible",
    );
  });

  it("deux jobs au même texte (doublon, ancienne version) : tous deux comparés, un seul texte envoyé", async () => {
    findMany.mockResolvedValue([
      { id: "a", outputJsonRaw: { title: "X", bodyHtml: "<p>même</p>" } },
      { id: "b", outputJsonRaw: { title: "X", bodyHtml: "<p>même</p>" } },
    ]);
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    expect(v.filter((x) => x.etat === "en_file").map((x) => x.id)).toEqual(["a", "b"]);
    expect(embedVoyageBatch.mock.calls[0]![0]).toHaveLength(1);
  });

  it("job sans texte exploitable : ignoré (rien à doubler)", async () => {
    findMany.mockResolvedValue([{ id: "a", outputJsonRaw: null }, ...jobs(1)]);
    const v = await portsContexteReel().voisins(contenu as never, "cur");
    expect(v.filter((x) => x.etat === "en_file")).toHaveLength(1);
  });
});
