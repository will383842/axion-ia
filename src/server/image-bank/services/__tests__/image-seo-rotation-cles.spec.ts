/**
 * Banque d'images, enrichissement SEO : bascule de clé Anthropic 1 -> 2.
 * Clé 1 sans crédit (400) -> succès avec la clé 2 ; un 429 ne fait PAS tourner.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  cles: [] as string[],
  findUnique: vi.fn(),
  transaction: vi.fn(),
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
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://example.test" } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: { findUnique: mocks.findUnique },
    imageAssetTranslation: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: mocks.transaction,
  },
}));
vi.mock("../image-country-detector.service", () => ({
  ImageCountryDetectorService: class {
    detectAndSave = vi.fn();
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

import { ImageSeoEnrichmentService } from "../image-seo-enrichment.service";

const CLE_1 = "cle-test-un";
const CLE_2 = "cle-test-deux";

function reponse() {
  const base = {
    alt: "Dirigeant de TPE devant un tableau de bord de suivi des ventes",
    caption:
      "Un dirigeant de TPE consulte un tableau de bord de suivi des ventes dans un bureau lumineux, avec des indicateurs clairs.",
    description:
      "Un dirigeant de petite entreprise consulte un tableau de bord qui regroupe les ventes, les stocks et les relances clients. Les indicateurs sont lisibles d'un coup d'oeil et aident à décider vite, sans tableur compliqué.",
    keywords_primary: "tableau de bord pme",
    keywords_secondary: ["pilotage", "ventes", "indicateurs", "tpe", "dirigeant"],
    ai_summary: "Un dirigeant de TPE suit ses ventes sur un tableau de bord.",
    embed_title: "Tableau de bord de suivi des ventes",
    meta_title: "Tableau de bord de suivi des ventes pour TPE",
    meta_description:
      "Un dirigeant de TPE suit ses ventes, ses stocks et ses relances clients sur un tableau de bord clair, lisible et simple à utiliser au quotidien, sans formation.",
    embedded_text_caption: "",
  };
  return { content: [{ type: "text", text: JSON.stringify(base) }] };
}

function erreurHttp(status: number, message: string): Error {
  return Object.assign(new Error(`${status} ${message}`), { status });
}

const input = { imageId: "img1", lang: "fr", mode: "regenerate" } as never;

describe("enrichissement SEO des images : bascule de clé Anthropic", () => {
  let journal: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cles.length = 0;
    mocks.marques.clear();
    journal = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("ANTHROPIC_API_KEY", CLE_1);
    vi.stubEnv("ANTHROPIC_API_KEY_2", CLE_2);
    vi.stubEnv("ANTHROPIC_API_KEY_3", "");
    vi.stubEnv("ANTHROPIC_KEY_ORDER_CONTENT_GEN", "");
    mocks.findUnique.mockResolvedValue({
      id: "img1",
      filePath: "gallery/a.avif",
      translations: [],
      geoPosition: null,
    });
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        imageAssetTranslation: { upsert: mocks.upsert },
        imageAsset: { update: mocks.update },
      }),
    );
  });
  afterEach(() => {
    journal.mockRestore();
    vi.unstubAllEnvs();
  });

  it("clé 1 : « credit balance is too low » (400) -> l'enrichissement réussit avec la clé 2", async () => {
    mocks.create
      .mockRejectedValueOnce(erreurHttp(400, "Your credit balance is too low to access the API"))
      .mockResolvedValueOnce(reponse());

    await new ImageSeoEnrichmentService().enrichAndSave(input);

    expect(mocks.cles).toEqual([CLE_1, CLE_2]);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    const texte = JSON.stringify(journal.mock.calls);
    expect(texte).not.toContain(CLE_1);
    expect(texte).not.toContain(CLE_2);
  });

  it("un 429 ne fait PAS tourner : erreur relancée, une seule clé essayée", async () => {
    mocks.create.mockRejectedValue(erreurHttp(429, "rate limit"));

    const erreur = await new ImageSeoEnrichmentService()
      .enrichAndSave(input)
      .catch((e: unknown) => e);

    expect((erreur as { status?: number }).status).toBe(429);
    expect(mocks.cles).toEqual([CLE_1]);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
