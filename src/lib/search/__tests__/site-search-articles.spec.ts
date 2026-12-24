/**
 * @vitest-environment node
 * RECH-1 : gardes de la recherche d'articles, sans base (les comportements SQL sont vérifiés sur Postgres réel par
 * tests/integration/recherche/).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.fn();
const findMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: (...a: unknown[]) => queryRaw(...a),
    article: { findMany: (...a: unknown[]) => findMany(...a) },
  },
}));
vi.mock("@/lib/knowledge/search-fts", () => ({
  searchKnowledge: async () => ({ hits: [], total: 0 }),
}));

import { searchSite } from "../site-search";

/** Texte SQL et valeurs liées du dernier appel (appel en gabarit étiqueté = requête paramétrée). */
function dernierAppel(): { sql: string; valeurs: unknown[] } {
  const [morceaux, ...valeurs] = queryRaw.mock.calls.at(-1) as [TemplateStringsArray, ...unknown[]];
  return { sql: morceaux.join("?"), valeurs };
}

async function motifs(query: string): Promise<string[]> {
  await searchSite({ query, locale: "fr" });
  return dernierAppel().valeurs.find(Array.isArray) as string[];
}

beforeEach(() => {
  queryRaw.mockReset().mockResolvedValue([]);
  findMany.mockReset().mockResolvedValue([]);
});

describe("recherche d'articles : gardes", () => {
  it.each(["", "   ", "a", " é ", "de la", "le les des aux", "% _ \\ \" '"])(
    "n'interroge pas la base pour %j",
    async (query) => {
      const r = await searchSite({ query, locale: "fr" });
      expect(r.articles).toEqual([]);
      expect(queryRaw).not.toHaveBeenCalled();
      expect(findMany).not.toHaveBeenCalled();
    },
  );

  it("découpe en mots, sans accents, sans mots vides ni doublons", async () => {
    expect(await motifs("La Relance de la relance d’un Client à Évry")).toEqual([
      "\\mrelance",
      "\\mclient",
      "\\mevry",
    ]);
  });

  it("pluriel simple : mot entier quand le s ou le x est retiré, « prix » intact", async () => {
    expect(await motifs("factures bureaux devis prix")).toEqual([
      "\\mfacture[sx]?\\M",
      "\\mbureau[sx]?\\M",
      "\\mdevi[sx]?\\M",
      "\\mprix",
    ]);
  });

  it("motifs du texte : tolérants aux accents et aux ligatures", async () => {
    await searchSite({ query: "trésorerie œuvre", locale: "fr" });
    const [, textes] = dernierAppel().valeurs.filter(Array.isArray) as string[][];
    expect(new RegExp(textes![0]!.replace("\\m", "")).test("trésorerie")).toBe(true);
    expect(new RegExp(textes![1]!.replace("\\m", "")).test("œuvre")).toBe(true);
  });

  it("coupe la requête à 100 caractères", async () => {
    expect(await motifs(`${"a".repeat(98)} bcdef`)).toEqual([`\\m${"a".repeat(98)}`]);
  });

  it("lit le texte seulement si titre et résumé donnent moins de 10 articles", async () => {
    await searchSite({ query: "facture", locale: "fr" });
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(queryRaw.mock.calls.map((c) => c[1])).toEqual([false, true]);

    queryRaw
      .mockReset()
      .mockResolvedValue(Array.from({ length: 10 }, (_, i) => ({ title: `t${i}`, slug: `s${i}` })));
    const r = await searchSite({ query: "facture", locale: "fr" });
    expect(r.articles).toHaveLength(10);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(queryRaw.mock.calls[0]![1]).toBe(false);
  });

  it("cherche un mot court en entier", async () => {
    expect(await motifs("IA PME")).toEqual(["\\mias?\\M", "\\mpmes?\\M"]);
  });

  it("borne le nombre de mots", async () => {
    const long = Array.from({ length: 40 }, (_, i) => `mot${i}`).join(" ");
    expect(await motifs(long)).toHaveLength(8);
  });

  it("ne colle jamais le texte de l'utilisateur dans le SQL", async () => {
    await searchSite({ query: "zzz'; DROP TABLE articles; --", locale: "fr" });
    const { sql, valeurs } = dernierAppel();
    expect(sql).not.toContain("zzz");
    expect(sql).not.toContain("drop");
    expect(valeurs).toContain("fr");
    expect(valeurs).toContain(10);
  });

  it("garde les filtres de publication", async () => {
    await searchSite({ query: "facture", locale: "fr" });
    const { sql } = dernierAppel();
    expect(sql).toContain("a.status = 'published'");
    expect(sql).toContain("a.indexation_tier = 'tier_1_indexable'");
    expect(sql).toContain("a.is_news = false");
  });

  it("base indisponible : liste vide, sans planter", async () => {
    queryRaw.mockRejectedValue(new Error("base indisponible"));
    findMany.mockRejectedValue(new Error("base indisponible"));
    const r = await searchSite({ query: "facture", locale: "fr" });
    expect(r.articles).toEqual([]);
  });
});
