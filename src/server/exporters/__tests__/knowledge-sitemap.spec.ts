/**
 * Tests data-layer KB sitemap (`knowledge-sitemap.ts`) — anti-fuite + EN-no-index.
 *
 * Le test du Route Handler (`app/sitemap-knowledge.xml/__tests__/route.spec.ts`)
 * MOCKE `listKnowledgeSitemapEntries`, donc il ne couvre PAS la logique métier de
 * confidentialité ni la porte EN au niveau données. Ce fichier verrouille :
 *
 *   1. La clause WHERE anti-fuite : SEULES les entrées `audience='public'` +
 *      `confidentiality='public'` + `status='published'` (lot 9 : plus de
 *      `deprecated`, la page publique répond 404) + `deletedAt=null` +
 *      `publishedAt <= now` + embargo passé sont émises.
 *      (régression ici = fuite sitemap d'un brouillon / contenu confidentiel /
 *      sous embargo → indexation Google d'un contenu non-public.)
 *   2. Une entrée sans translation FR est ignorée (KB factory = FR-only).
 *   3. Build stub.invalid → [] (ADR 0026, pas d'appel DB au build).
 *   4. `buildKnowledgeSitemapChunk` : EN désactivé → AUCUNE URL /en/ ni hreflang
 *      `en` ; EN activé → paire FR+EN. (anti-régression du 301 EN→FR.)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { findManyMock, isEnDisabledMock } = vi.hoisted(() => ({
  findManyMock: vi.fn(),
  isEnDisabledMock: vi.fn<() => boolean>(() => true),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { knowledgeEntry: { findMany: findManyMock, count: vi.fn() } },
}));
vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));
vi.mock("@/content/knowledge/routes", () => ({
  // Fidèle au contrat RÉEL : buildKbPublicUrl renvoie un chemin SANS préfixe de
  // locale (ex. `/blog/slug`) — c'est l'exporter qui ajoute `/fr` / `/en`.
  // (L'ancien mock incluait la locale, masquant l'absence de préfixe en prod.)
  buildKbPublicUrl: (_type: string, _locale: string, slug: string) => `/r/${slug}`,
  KB_TYPES_SANS_PAGE_OUVERTE: ["guide", "case_study"],
}));
vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({
  isEnLocaleDisabled: () => isEnDisabledMock(),
}));

import {
  listKnowledgeSitemapEntries,
  buildKnowledgeSitemapChunk,
  __resetKnowledgeSitemapCache,
} from "../knowledge-sitemap";
import { SitemapDbIndisponibleError } from "@/lib/seo/sitemap-erreur";

const FR_TR = { locale: "fr", slug: "cadrage-ia", updatedAt: new Date("2026-06-10T00:00:00Z") };
const EN_TR = { locale: "en", slug: "ai-scoping", updatedAt: new Date("2026-06-10T00:00:00Z") };

function entry(over: Record<string, unknown> = {}) {
  return {
    id: "e1",
    type: "tool_review",
    status: "published",
    publishedAt: new Date("2026-06-01T00:00:00Z"),
    updatedAt: new Date("2026-06-10T00:00:00Z"),
    translations: [FR_TR, EN_TR],
    ...over,
  };
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://app:app@db:5432/app"); // PAS stub.invalid
  findManyMock.mockReset();
  isEnDisabledMock.mockReturnValue(true);
  __resetKnowledgeSitemapCache();
});

describe("listKnowledgeSitemapEntries · clause WHERE anti-fuite", () => {
  it("ne demande QUE le public/published/non-supprimé/non-embargo", async () => {
    findManyMock.mockResolvedValue([]);
    await listKnowledgeSitemapEntries();
    const where = findManyMock.mock.calls[0]?.[0]?.where;
    expect(where.audience).toBe("public");
    expect(where.confidentiality).toBe("public");
    // Lot 9 : aligné sur la page publique (`publicEntryFilter`) — ni `deprecated`,
    // ni fiche sans date de publication.
    expect(where.status).toBe("published");
    expect(where.deletedAt).toBeNull();
    expect(where.publishedAt).toHaveProperty("lte");
    // Embargo : embargoUntil <= now (ou null).
    expect(Array.isArray(where.AND)).toBe(true);
    expect(JSON.stringify(where.AND)).toContain("embargoUntil");
  });

  it("écarte le type guide (/guide-ia/<slug> n'a pas de page de détail)", async () => {
    findManyMock.mockResolvedValue([entry({ type: "guide" }), entry({ id: "e2" })]);
    const out = await listKnowledgeSitemapEntries();
    expect(out).toHaveLength(1);
  });

  it("base injoignable : [] en mode tolérant, SitemapDbIndisponibleError en mode strict", async () => {
    const panne = Object.assign(new Error("injoignable"), { code: "P1001" });
    findManyMock.mockRejectedValue(panne);
    await expect(listKnowledgeSitemapEntries()).resolves.toEqual([]);
    await expect(listKnowledgeSitemapEntries(new Map(), { strict: true })).rejects.toBeInstanceOf(
      SitemapDbIndisponibleError,
    );
  });

  it("pannes P2024 et PrismaClientInitializationError (sans code) : reconnues via la vraie estPanneBase", async () => {
    const pannes = [
      Object.assign(new Error("pool épuisé"), { code: "P2024" }),
      Object.assign(new Error("init"), { name: "PrismaClientInitializationError" }),
    ];
    for (const panne of pannes) {
      findManyMock.mockRejectedValue(panne);
      await expect(listKnowledgeSitemapEntries()).resolves.toEqual([]);
      await expect(listKnowledgeSitemapEntries(new Map(), { strict: true })).rejects.toBeInstanceOf(
        SitemapDbIndisponibleError,
      );
    }
  });

  it("erreur ordinaire (bug de code) : remonte telle quelle", async () => {
    findManyMock.mockRejectedValue(new Error("boom"));
    await expect(listKnowledgeSitemapEntries()).rejects.toThrow("boom");
  });

  it("émet une entrée publique avec son URL FR canonique", async () => {
    findManyMock.mockResolvedValue([entry()]);
    const out = await listKnowledgeSitemapEntries();
    expect(out).toHaveLength(1);
    expect(out[0]?.url).toBe("https://axion-ia.com/fr/r/cadrage-ia");
    expect(out[0]?.status).toBe("published");
  });

  it("ignore une entrée sans translation FR (KB factory = FR-only)", async () => {
    findManyMock.mockResolvedValue([entry({ translations: [EN_TR] })]);
    const out = await listKnowledgeSitemapEntries();
    expect(out).toHaveLength(0);
  });

  it("build stub.invalid → [] (aucun appel DB)", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    const out = await listKnowledgeSitemapEntries();
    expect(out).toEqual([]);
    expect(findManyMock).not.toHaveBeenCalled();
  });
});

describe("buildKnowledgeSitemapChunk · EN-no-index", () => {
  it("EN désactivé : aucune URL /en/ ni hreflang en", async () => {
    isEnDisabledMock.mockReturnValue(true);
    findManyMock.mockResolvedValue([entry()]);
    const chunk = await buildKnowledgeSitemapChunk(1, 1000);
    const urls = chunk.map((c) => c.url);
    expect(urls).toContain("https://axion-ia.com/fr/r/cadrage-ia");
    expect(urls.some((u) => u.includes("/en/"))).toBe(false);
    const langs = chunk[0]?.alternates?.languages ?? {};
    expect(langs).not.toHaveProperty("en");
    expect(langs).toHaveProperty("fr");
    expect(langs).toHaveProperty("x-default");
  });

  it("EN activé : paire FR + EN avec hreflang en", async () => {
    isEnDisabledMock.mockReturnValue(false);
    findManyMock.mockResolvedValue([entry()]);
    const chunk = await buildKnowledgeSitemapChunk(1, 1000);
    const urls = chunk.map((c) => c.url);
    expect(urls).toContain("https://axion-ia.com/fr/r/cadrage-ia");
    expect(urls).toContain("https://axion-ia.com/en/r/ai-scoping");
    const langs = chunk[0]?.alternates?.languages ?? {};
    expect(langs).toHaveProperty("en");
  });
});

describe("S2-3 · aucune page potentiellement noindex dans sitemap-knowledge", () => {
  it.each(["article", "faq", "glossary_term"])(
    "le type %s n'est jamais émis (sa page cible a sa propre règle et son propre plan)",
    async (type) => {
      findManyMock.mockResolvedValue([entry({ type }), entry({ id: "e2", type: "tool_review" })]);
      const out = await listKnowledgeSitemapEntries();
      expect(out).toHaveLength(1);
    },
  );

  it("la requête écarte ces types côté base (liste et compte alignés)", async () => {
    findManyMock.mockResolvedValue([]);
    await listKnowledgeSitemapEntries();
    const where = findManyMock.mock.calls.at(-1)?.[0]?.where;
    expect(where.type).toEqual({ notIn: ["article", "faq", "glossary_term"] });
  });
});
