// @vitest-environment node
/**
 * Panne de base ≠ fiche absente : la lecture de la galerie LÈVE (aucun catch), donc la page
 * rend un 5xx non caché et jamais un 404 + noindex. Ce test verrouille ce comportement.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ traduction: vi.fn(), notFound: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.traduction },
    imageAsset: { findFirst: vi.fn(), findMany: vi.fn() },
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    bd.notFound();
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("next/image", () => ({ getImageProps: () => ({ props: {} }) }));
vi.mock("react-dom", () => ({ default: { preload: vi.fn() }, preload: vi.fn() }));
vi.mock("@/components/galerie/GalleryGrid", () => ({ GalleryGrid: () => null }));
vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({ isEnLocaleDisabled: () => true }));

import ImageDetailPublicPage, { generateMetadata } from "../page";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

const PARAMS = Promise.resolve({ locale: "fr" as const, slug: "une-fiche" });

describe("galerie/[slug] : panne de base", () => {
  beforeEach(() => {
    bd.traduction.mockReset().mockRejectedValue(new Error("base injoignable"));
    bd.notFound.mockReset();
  });

  it("la page lève, notFound n'est jamais appelé", async () => {
    await expect(ImageDetailPublicPage({ params: PARAMS })).rejects.toThrow("base injoignable");
    expect(bd.notFound).not.toHaveBeenCalled();
  });

  it("generateMetadata lève aussi (pas de noindex mis en cache)", async () => {
    await expect(generateMetadata({ params: PARAMS })).rejects.toThrow("base injoignable");
  });
});
