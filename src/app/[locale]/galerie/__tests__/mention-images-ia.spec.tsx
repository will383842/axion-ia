// @vitest-environment node
/**
 * IMAGES-153 — là où le hub annonce la licence CC BY, il précise que les images faites par IA n'en
 * annoncent aucune.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nouvelle = vi.hoisted(() => ({ valeur: false }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      groupBy: vi.fn().mockResolvedValue([]),
    },
  },
}));
vi.mock("next/navigation", () => ({
  permanentRedirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => nouvelle.valeur,
  avecApercu: (_: string, meta: unknown) => meta,
}));
vi.mock("@/components/galerie/GalleryGrid", () => ({ GalleryGrid: () => null }));

import GalleryIndexPage from "../page";
import { BREF_GALERIE_2027 } from "../_v2027/contenu-2027";
import { MENTION_SANS_LICENCE_IA } from "../hub-contenu";

const rendre = async (searchParams: Record<string, string>) =>
  renderToStaticMarkup(
    await GalleryIndexPage({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve(searchParams),
    }),
  );
/** Phrases de licence visibles, hors métadonnées et données structurées. */
const LIGNE = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, "");

beforeEach(() => {
  nouvelle.valeur = false;
});

describe("images faites par IA : la précision accompagne la licence du hub", () => {
  it("la phrase dit bien qu'aucune licence n'est annoncée", () => {
    expect(MENTION_SANS_LICENCE_IA).toBe("Les images faites par IA n’annoncent aucune licence.");
    expect(BREF_GALERIE_2027).toContain(MENTION_SANS_LICENCE_IA);
  });

  it.each([
    ["hub en sections", {}],
    ["vue d'une rubrique", { module: "audits" }],
  ])("%s", async (_, searchParams) => {
    expect(LIGNE(await rendre(searchParams))).toContain(
      `hors logos et images réservées. ${MENTION_SANS_LICENCE_IA}`,
    );
  });

  it("gabarit 2027", async () => {
    nouvelle.valeur = true;
    expect(LIGNE(await rendre({ module: "audits" }))).toContain(MENTION_SANS_LICENCE_IA);
  });
});
