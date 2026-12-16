// @vitest-environment node
/** Panne de base : le lecteur lève → la page lève, jamais notFound() ni noindex. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fetch: vi.fn(), notFound: vi.fn(), redirect: vi.fn() }));

vi.mock("@/lib/knowledge/public-fetch", () => ({ fetchPublicKbBySlug: m.fetch }));
vi.mock("@/lib/knowledge/slug-history", () => ({ findRedirectFromHistory: vi.fn() }));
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
    m.notFound();
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
  permanentRedirect: m.redirect,
}));

import ConnaissanceDetail, { generateMetadata } from "../page";

const PARAMS = Promise.resolve({ locale: "fr", slug: "une-fiche" });

describe("connaissances/[slug] : panne de base", () => {
  beforeEach(() => {
    m.fetch.mockReset().mockRejectedValue(new Error("lecture indisponible"));
    m.notFound.mockReset();
  });

  it("la page lève, notFound jamais appelé", async () => {
    await expect(ConnaissanceDetail({ params: PARAMS })).rejects.toThrow("lecture indisponible");
    expect(m.notFound).not.toHaveBeenCalled();
  });

  it("generateMetadata lève (pas de noindex sur panne)", async () => {
    await expect(generateMetadata({ params: PARAMS })).rejects.toThrow("lecture indisponible");
  });
});
