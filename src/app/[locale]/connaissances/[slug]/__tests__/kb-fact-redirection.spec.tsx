// @vitest-environment node
/** P-technique-4 : 301 d'essai seulement drapeau allumé ET cible publique ; sinon 404. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock("@/lib/knowledge/public-fetch", () => ({ fetchPublicKbBySlug: m.fetch }));
vi.mock("@/lib/knowledge/slug-history", () => ({
  findRedirectFromHistory: vi.fn(async () => null),
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/i18n/routing", () => ({
  routing: { locales: ["fr", "en"] },
  STATIC_LOCALES: ["fr", "en"],
}));
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async () => (k: string) => k,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  permanentRedirect: (url: string) => {
    throw new Error(`301 ${url}`);
  },
}));

import ConnaissanceDetail from "../page";

const appeler = (slug: string) =>
  ConnaissanceDetail({ params: Promise.resolve({ locale: "fr", slug }) });

describe("connaissances/[slug] : kb-fact retirées", () => {
  beforeEach(() => {
    m.fetch.mockReset();
    m.fetch.mockImplementation(async (slug: string) =>
      slug === "kb-fact-audit-004-fr" ? { title: "cible" } : null,
    );
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("drapeau éteint : 404", async () => {
    vi.stubEnv("KB_FACT_REDIRECTIONS_ESSAI", "");
    await expect(appeler("kb-fact-audit-022-fr")).rejects.toThrow("404");
  });

  it("drapeau allumé : redirection vers la cible publique", async () => {
    vi.stubEnv("KB_FACT_REDIRECTIONS_ESSAI", "true");
    await expect(appeler("kb-fact-audit-022-fr")).rejects.toThrow(
      "301 /fr/connaissances/kb-fact-audit-004-fr",
    );
  });

  it("cible non publique : 404", async () => {
    vi.stubEnv("KB_FACT_REDIRECTIONS_ESSAI", "true");
    await expect(appeler("kb-fact-audit-015-fr")).rejects.toThrow("404");
  });
});
