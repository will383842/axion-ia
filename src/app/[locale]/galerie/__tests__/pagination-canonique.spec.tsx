// @vitest-environment node
/**
 * G1 — hub `/fr/galerie` paginé.
 *
 * Défaut verrouillé : `?page=2` (… 12) déclarait pour canonique `/fr/galerie`,
 * donc les pages 2 à 12 se disaient copies de la page 1. Chaque page doit
 * désormais porter SA canonique auto-référencée (page 1 = hub nu), exposer
 * `rel="prev"` / `rel="next"` et répondre 404 hors bornes.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  findMany: vi.fn(),
  count: vi.fn(),
  groupBy: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { imageAsset: { findMany: bd.findMany, count: bd.count, groupBy: bd.groupBy } },
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
  permanentRedirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT;301;${url}`);
  },
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...reste
  }: {
    href: string;
    children?: ReactNode;
    className?: string;
    rel?: string;
    "aria-current"?: "page" | "true";
  }) => (
    <a href={href} {...reste}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/galerie/GalleryGrid", () => ({
  GalleryGrid: () => null,
}));

import GalleryIndexPage, { generateMetadata } from "../page";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
const PARAMS_FR = Promise.resolve({ locale: "fr" as const });

type Recherche = { page?: string; module?: string };

const chercher = (recherche: Recherche = {}): Promise<Recherche> => Promise.resolve(recherche);

const rendre = async (recherche: Recherche = {}): Promise<string> =>
  renderToStaticMarkup(
    (await GalleryIndexPage({
      params: PARAMS_FR,
      searchParams: chercher(recherche),
    })) as ReactNode,
  );

async function canonique(recherche: Recherche = {}): Promise<string> {
  const meta = await generateMetadata({
    params: PARAMS_FR,
    searchParams: chercher(recherche),
  });
  return String(meta.alternates?.canonical ?? "");
}

beforeEach(() => {
  // 288 images = 12 pages de 24.
  bd.findMany.mockReset().mockResolvedValue([]);
  bd.count.mockReset().mockResolvedValue(288);
  bd.groupBy.mockReset().mockResolvedValue([]);
});

describe("G1 — canonique auto-référencée par page", () => {
  it("page 1 (sans paramètre) = hub nu", async () => {
    expect(await canonique()).toBe(`${SITE_URL}/fr/galerie`);
  });

  it("?page=1 est canonicalisé vers le hub nu, sans paramètre", async () => {
    expect(await canonique({ page: "1" })).toBe(`${SITE_URL}/fr/galerie`);
  });

  it("chaque page 2 à 12 a sa propre canonique", async () => {
    for (const n of [2, 3, 7, 12]) {
      expect(await canonique({ page: String(n) })).toBe(`${SITE_URL}/fr/galerie?page=${n}`);
    }
  });

  it("les pages ne se déclarent plus copies les unes des autres", async () => {
    const p2 = await canonique({ page: "2" });
    const p3 = await canonique({ page: "3" });
    const p1 = await canonique();
    expect(p2).not.toBe(p1);
    expect(p3).not.toBe(p2);
  });

  it("conserve les filtres dans la canonique paginée", async () => {
    expect(await canonique({ module: "audits", page: "2" })).toBe(
      `${SITE_URL}/fr/galerie?module=audits&page=2`,
    );
  });
});

// Le hub nu n'a plus de liste paginée (L6) : la pagination vit dans les vues « voir tout »,
// ici `?module=audits`.
describe("L6 — `?page=N` du hub nu → 301 vers le hub", () => {
  it.each(["1", "2", "7", "12", "13"])("/fr/galerie?page=%s → 301 /fr/galerie", async (page) => {
    await expect(rendre({ page })).rejects.toThrow("NEXT_REDIRECT;301;/fr/galerie");
  });

  it("une page mal formée reste un 404 franc, jamais une redirection", async () => {
    await expect(rendre({ page: "01" })).rejects.toThrow(/404/);
  });

  it("sans `page`, le hub nu se sert (200)", async () => {
    await expect(rendre()).resolves.toContain("Parcourir par thème");
  });

  it("une vue filtrée garde sa pagination, sans redirection", async () => {
    await expect(rendre({ module: "audits", page: "2" })).resolves.toContain("Pagination");
  });
});

describe("G1 — 404 hors bornes", () => {
  it.each(["0", "-1", "2.5", "abc", "01", ""])("?page=%s → 404", async (page) => {
    await expect(rendre({ module: "audits", page })).rejects.toThrow(/404/);
  });

  it("au-delà de la dernière page (12) → 404", async () => {
    await expect(rendre({ module: "audits", page: "13" })).rejects.toThrow(/404/);
  });

  it("la dernière page reste servie", async () => {
    const html = await rendre({ module: "audits", page: "12" });
    expect(html).toContain("Audit IA");
  });

  it("une banque vide garde la page 1 valide et refuse la page 2", async () => {
    bd.count.mockResolvedValue(0);
    expect(await rendre({ module: "audits" })).toContain("0 image");
    await expect(rendre({ module: "audits", page: "2" })).rejects.toThrow(/404/);
  });
});

describe("G1 — liens précédent / suivant explicites", () => {
  it("page 2 : prev vers le hub nu (page 1), next vers la page 3", async () => {
    const html = await rendre({ module: "audits", page: "2" });
    expect(html).toMatch(/<link rel="prev" href="\/fr\/galerie\?module=audits"\/>/);
    expect(html).toMatch(/<link rel="next" href="\/fr\/galerie\?module=audits&(?:amp;)?page=3"\/>/);
    expect(html).toContain("Précédent");
    expect(html).toContain("Suivant");
  });

  it("page 1 : pas de prev, un next", async () => {
    const html = await rendre({ module: "audits" });
    expect(html).not.toContain('rel="prev"');
    expect(html).toMatch(/<link rel="next" href="\/fr\/galerie\?module=audits&(?:amp;)?page=2"\/>/);
  });

  it("dernière page : un prev, pas de next", async () => {
    const html = await rendre({ module: "audits", page: "12" });
    expect(html).toMatch(
      /<link rel="prev" href="\/fr\/galerie\?module=audits&(?:amp;)?page=11"\/>/,
    );
    expect(html).not.toContain('rel="next"');
  });
});
