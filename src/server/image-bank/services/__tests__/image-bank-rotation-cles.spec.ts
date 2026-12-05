/**
 * Banque d'images : bascule de clé Anthropic 1 -> 2 -> 3 (service de traduction).
 * Clé 1 sans crédit (400) -> succès avec la clé 2 ; un 429 ne fait PAS tourner.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  cles: [] as string[],
  findUnique: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn(),
  marques: new Map<string, string>(),
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages: { create: (p: unknown) => Promise<unknown> };
    constructor(opts: { apiKey: string }) {
      mocks.cles.push(opts.apiKey);
      this.messages = { create: mocks.create };
    }
  },
}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.test", NODE_ENV: "production" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: { findUnique: mocks.findUnique, update: mocks.update },
    imageAssetTranslation: { upsert: mocks.upsert },
  },
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    mget: async (...cles: string[]) => cles.map((c) => mocks.marques.get(c) ?? null),
    set: async (cle: string, valeur: string) => {
      mocks.marques.set(cle, valeur);
      return "OK";
    },
  },
}));
vi.mock("@/server/content-gen/providers/anthropic-credit-alert", () => ({
  alerterCleAnthropic: vi.fn().mockResolvedValue(true),
}));

import { ImageTranslationService } from "../image-translation.service";

const CLE_1 = "cle-test-un";
const CLE_2 = "cle-test-deux";

function reponse() {
  const base = {
    title: "Dirigeant de TPE devant un tableau de bord",
    slug: "dirigeant-tpe-tableau-de-bord",
    alt: "Dirigeant de TPE devant un tableau de bord de suivi des ventes",
    caption: "Un dirigeant de TPE consulte un tableau de bord.",
    description: "Un dirigeant consulte ses indicateurs de ventes.",
    meta_title: "Tableau de bord pour TPE",
    meta_description: "Un dirigeant de TPE suit ses ventes sur un tableau de bord clair.",
    og_title: "Tableau de bord TPE",
    og_description: "Suivi des ventes",
    ai_summary: "Un dirigeant de TPE suit ses ventes.",
    embed_title: "Tableau de bord",
  };
  return { content: [{ type: "text", text: JSON.stringify(base) }] };
}

function erreurHttp(status: number, message: string): Error {
  return Object.assign(new Error(`${status} ${message}`), { status });
}

const input = {
  imageId: "img1",
  sourceLang: "fr",
  targetLang: "en",
  imageUrl: "https://example.test/a.webp",
} as never;

describe("banque d'images : bascule de clé Anthropic", () => {
  let journal: ReturnType<typeof vi.spyOn>;

  afterEach(() => {
    journal.mockRestore();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    journal = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.cles.length = 0;
    mocks.marques.clear();
    vi.stubEnv("ANTHROPIC_API_KEY", CLE_1);
    vi.stubEnv("ANTHROPIC_API_KEY_2", CLE_2);
    vi.stubEnv("ANTHROPIC_API_KEY_3", "");
    vi.stubEnv("ANTHROPIC_KEY_ORDER_CONTENT_GEN", "");
    mocks.findUnique.mockResolvedValue({
      id: "img1",
      filePath: "gallery/a.avif",
      sourceType: "photo",
      aiModel: null,
      targetCountries: [],
      geoPlacename: null,
      keywordsPrimary: null,
      translations: [
        {
          languageCode: "fr",
          slug: "source",
          title: "Source",
          alt: "Source",
          caption: null,
          description: null,
          metaTitle: null,
          metaDescription: null,
          aiSummary: null,
        },
      ],
    });
  });

  it("clé 1 : « credit balance is too low » (400) -> la traduction réussit avec la clé 2", async () => {
    mocks.create
      .mockRejectedValueOnce(erreurHttp(400, "Your credit balance is too low to access the API"))
      .mockResolvedValueOnce(reponse());

    await new ImageTranslationService().translateAndSave(input);

    expect(mocks.cles).toEqual([CLE_1, CLE_2]);
    expect(mocks.upsert).toHaveBeenCalledTimes(1);
    const texte = JSON.stringify(journal.mock.calls);
    expect(texte).not.toContain(CLE_1);
    expect(texte).not.toContain(CLE_2);
  });

  it("un 429 ne fait PAS tourner : erreur relancée, une seule clé essayée", async () => {
    mocks.create.mockRejectedValue(erreurHttp(429, "rate limit"));

    const erreur = await new ImageTranslationService()
      .translateAndSave(input)
      .catch((e: unknown) => e);

    expect((erreur as { status?: number }).status).toBe(429);
    expect(mocks.cles).toEqual([CLE_1]);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });
});
