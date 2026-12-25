import { beforeEach, describe, expect, it, vi } from "vitest";

const { findManyMock, redisGetMock, redisSetMock, embedMock, readCfgMock, persistMock, coutMock } =
  vi.hoisted(() => ({
    findManyMock: vi.fn(),
    redisGetMock: vi.fn(),
    redisSetMock: vi.fn(),
    embedMock: vi.fn(),
    readCfgMock: vi.fn(),
    persistMock: vi.fn(),
    coutMock: vi.fn(),
  }));

vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findMany: findManyMock } } }));
vi.mock("@/lib/redis", () => ({ redis: { get: redisGetMock, set: redisSetMock } }));
vi.mock("@/lib/knowledge/embeddings", () => ({ generateEmbedding: embedMock }));
vi.mock("@/server/content-gen/lib/couts-tiers", () => ({ inscrireCoutEmbedding: coutMock }));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: readCfgMock,
  persistContentGenConfig: persistMock,
}));

import {
  chargerCorpusActus,
  journaliserEcartes,
  vecteurSujet,
  type EcarteJournal,
} from "../sujet-actualite-io";
import { detecterMemeSujet, encoderEmb, extraireEntites } from "../sujet-actualite";

const reel = (v: number[]) => ({
  embedding: v,
  model: "voyage-3",
  modelVersion: "2026-06",
  dimensionality: v.length,
  tokensUsed: 40,
});

function ligne(id: string, status: string, titre: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    status,
    inputPayload: { rssTitle: titre, rssDescription: "Résumé.", rssSourceName: "Site A", ...extra },
    outputJsonRaw: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  redisGetMock.mockResolvedValue(null);
  redisSetMock.mockResolvedValue("OK");
  embedMock.mockResolvedValue(reel([1, 0]));
  readCfgMock.mockResolvedValue([]);
  persistMock.mockResolvedValue(undefined);
});

describe("chargerCorpusActus", () => {
  it("lit 14 jours de jobs blog_from_rss de TOUS statuts, rejetés et annulés compris", async () => {
    const depuis = new Date("2026-12-06T00:00:00Z");
    findManyMock.mockResolvedValue([
      ligne("a", "cancelled", "Cancelled story"),
      ligne("b", "needs_review", "Review story"),
      ligne("c", "published", "Published story"),
      ligne("d", "failed", "Failed story"),
    ]);
    const corpus = await chargerCorpusActus(depuis);
    const where = findManyMock.mock.calls[0]?.[0].where;
    expect(where.contentType).toBe("blog_from_rss");
    expect(where.createdAt).toEqual({ gte: depuis });
    expect(where.status).toBeUndefined();
    expect(findManyMock.mock.calls[0]?.[0].take).toBe(200);
    expect(corpus?.map((c) => c.id)).toEqual(["a", "b", "c", "d"]);
    expect(corpus?.find((c) => c.id === "c")?.source).toBe("publie");
    expect(corpus?.find((c) => c.id === "a")?.source).toBe("en_file");
  });

  it("applique exclureJobId et avantLe, et prend le titre de outputJsonRaw sans rssTitle", async () => {
    const avantLe = new Date("2026-12-19T10:00:00Z");
    findManyMock.mockResolvedValue([
      { id: "z", status: "cancelled", inputPayload: {}, outputJsonRaw: { title: "Titre généré" } },
    ]);
    const corpus = await chargerCorpusActus(new Date(0), { exclureJobId: "moi", avantLe });
    const where = findManyMock.mock.calls[0]?.[0].where;
    expect(where.id).toEqual({ not: "moi" });
    expect(where.createdAt.lt).toBe(avantLe);
    expect(corpus?.[0]?.titreSource).toBe("Titre généré");
  });

  it("base en erreur → null", async () => {
    findManyMock.mockRejectedValue(new Error("db down"));
    expect(await chargerCorpusActus(new Date())).toBeNull();
  });

  it("anciens jobs : vecteur du cache Redis, 20 calculs au plus, aucune écriture dans le job", async () => {
    const lignes = Array.from({ length: 25 }, (_, i) => ligne(`j${i}`, "queued", `Story ${i}`));
    findManyMock.mockResolvedValue(lignes);
    const corpus = await chargerCorpusActus(new Date(0));
    expect(embedMock).toHaveBeenCalledTimes(20);
    expect(redisSetMock).toHaveBeenCalledTimes(20);
    expect(redisSetMock.mock.calls[0]?.[0]).toBe("rss-sujet:j0");
    expect(redisSetMock.mock.calls[0]?.[2]).toBe("EX");
    expect(redisSetMock.mock.calls[0]?.[3]).toBe(15 * 86_400);
    expect(corpus?.filter((c) => c.emb === null)).toHaveLength(5);

    embedMock.mockClear();
    redisGetMock.mockResolvedValue(encoderEmb([0, 1]));
    const encore = await chargerCorpusActus(new Date(0));
    expect(embedMock).not.toHaveBeenCalled();
    expect(encore?.every((c) => c.emb !== null)).toBe(true);
  });

  it("exclut de la requête les jobs annulés pour « Doublon de sujet »", async () => {
    findManyMock.mockResolvedValue([]);
    await chargerCorpusActus(new Date(0));
    const where = findManyMock.mock.calls[0]?.[0].where;
    expect(where.NOT).toBeUndefined();
    // Forme en OR : un job annulé SANS message (annulé à la main) reste dans le corpus, car
    // `NOT (status = cancelled AND errorMessage LIKE …)` l'écarterait par la logique NULL de SQL.
    expect(where.OR).toEqual([
      { status: { not: "cancelled" } },
      { errorMessage: null },
      { NOT: { errorMessage: { startsWith: "Doublon de sujet" } } },
    ]);
  });

  it("saturation : A publié + B annulé comme doublon → un 3e article distinct est ACCEPTÉ", async () => {
    // Le filtre base écarte B ; le corpus ne contient que A (+ un autre article du même acteur).
    findManyMock.mockResolvedValue([
      ligne("a", "published", "Acme lance son assistant IA pour les PME"),
    ]);
    const corpus = (await chargerCorpusActus(new Date(0))) ?? [];
    expect(corpus.map((c) => c.id)).toEqual(["a"]);
    const titre = "Acme ouvre un centre de données en Bretagne";
    const d = detecterMemeSujet(
      {
        titreSource: titre,
        entites: extraireEntites(titre, ""),
        entitesTitre: ["acme"],
        emb: null,
      },
      corpus,
    );
    expect(d?.regle).not.toBe("saturation_acteur");
  });

  it("budget de temps épuisé → plus aucun calcul de vecteur", async () => {
    findManyMock.mockResolvedValue(
      Array.from({ length: 5 }, (_, i) => ligne(`t${i}`, "queued", `Story ${i}`)),
    );
    const corpus = await chargerCorpusActus(new Date(0), { budgetMsVecteurs: 0 });
    expect(embedMock).not.toHaveBeenCalled();
    expect(corpus?.every((c) => c.emb === null)).toBe(true);
  });

  it("plafondVecteurs : 5 calculs au plus, le reste sans vecteur", async () => {
    findManyMock.mockResolvedValue(
      Array.from({ length: 12 }, (_, i) => ligne(`p${i}`, "queued", `Story ${i}`)),
    );
    const corpus = await chargerCorpusActus(new Date(0), { plafondVecteurs: 5 });
    expect(embedMock).toHaveBeenCalledTimes(5);
    expect(corpus?.filter((c) => c.emb === null)).toHaveLength(7);
  });

  it("réutilise sujetCle.emb d'un job récent sans rappeler Voyage", async () => {
    findManyMock.mockResolvedValue([
      ligne("n", "queued", "Neuf", {
        sujetCle: {
          entitesTitre: ["acme"],
          entites: ["acme"],
          emb: encoderEmb([1, 0]),
          modele: "m",
        },
      }),
    ]);
    const corpus = await chargerCorpusActus(new Date(0));
    expect(embedMock).not.toHaveBeenCalled();
    expect(corpus?.[0]?.emb).toEqual([1, 0]);
    expect(corpus?.[0]?.entites).toEqual(["acme"]);
  });
});

describe("vecteurSujet", () => {
  it("renvoie le vecteur et inscrit le coût", async () => {
    const v = await vecteurSujet("texte", "job-1");
    expect(v?.emb).toEqual([1, 0]);
    expect(coutMock).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job-1", tokensUsed: 40 }),
    );
  });

  it("Voyage en erreur → null, et la décision devient dégradée (secours lexical)", async () => {
    embedMock.mockRejectedValue(new Error("voyage 500"));
    expect(await vecteurSujet("x")).toBeNull();
    const t = (s: string) => ({
      titreSource: s,
      entites: extraireEntites(s, "Acme confirms."),
      emb: null,
    });
    const r = detecterMemeSujet(t("Acme launches payroll assistant for small firms"), [
      { ...t("Acme unveils payroll assistant for small firms"), id: "x", source: "en_file" },
    ]);
    expect(r?.degrade).toBe(true);
  });

  it("modèle « -stub » (pas de clé) → null, sans coût", async () => {
    embedMock.mockResolvedValue({ ...reel([1, 0]), modelVersion: "2026-06-stub" });
    expect(await vecteurSujet("x")).toBeNull();
  });

  it("délai de 5 s dépassé → null", async () => {
    vi.useFakeTimers();
    try {
      embedMock.mockReturnValue(new Promise(() => undefined));
      const p = vecteurSujet("x");
      await vi.advanceTimersByTimeAsync(5_001);
      expect(await p).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("journaliserEcartes", () => {
  const e = (n: number): EcarteJournal => ({
    hash: `h${n}`,
    date: "2026-12-20T08:00:00.000Z",
    titreSource: `Titre ${n}`,
    site: "Site",
    lien: null,
    avecId: "j",
    avecTitre: "Autre",
    regle: "meme_annonce",
    score: 0.9,
    degrade: false,
  });

  it("plafonne à 200 en gardant les plus récents", async () => {
    readCfgMock.mockResolvedValue(Array.from({ length: 199 }, (_, i) => e(i)));
    await journaliserEcartes([e(1000), e(1001), e(1002)]);
    const ecrit = persistMock.mock.calls[0]?.[1] as EcarteJournal[];
    expect(persistMock.mock.calls[0]?.[0]).toBe("rss_doublons_ecartes");
    expect(ecrit).toHaveLength(200);
    expect(ecrit[199]?.hash).toBe("h1002");
    expect(ecrit[0]?.hash).toBe("h2");
  });

  it("déduplique par hash d'item (rejeu)", async () => {
    readCfgMock.mockResolvedValue([e(1)]);
    await journaliserEcartes([e(1)]);
    expect(persistMock).not.toHaveBeenCalled();
    await journaliserEcartes([e(2), e(2)]);
    expect((persistMock.mock.calls[0]?.[1] as EcarteJournal[]).map((x) => x.hash)).toEqual([
      "h1",
      "h2",
    ]);
  });

  it("ne lève jamais quand la base est en panne", async () => {
    readCfgMock.mockRejectedValue(new Error("db"));
    await expect(journaliserEcartes([e(1)])).resolves.toBeUndefined();
  });
});
