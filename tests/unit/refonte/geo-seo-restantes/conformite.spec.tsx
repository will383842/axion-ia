/**
 * Lot GEO et SEO des pages restantes (26/12/2026) : un bloc par famille, mesuré sur les métadonnées servies et le
 * rendu réel de chaque `page.tsx`. Relevé : `docs/refonte/geo-seo-pages-restantes.md`.
 */
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["BULLMQ_DISABLED"] = "true";
  process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
});
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://axion-ia.com" } }));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("next-intl/server", () => ({
  setRequestLocale: vi.fn(),
  getLocale: async () => "fr",
  getTranslations: async () => (cle: string) => cle,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={`/fr${href}`}>{children}</a>
  ),
}));
vi.mock("@/lib/prisma", async () => (await import("../geo-seo-confiance/base")).fausseBase());
vi.mock("@/server/videos/lecture", async () => {
  const { uneVideo } = await import("../../../../src/app/[locale]/videos/__tests__/fixture");
  const videos = [1, 2, 3].map((i) => uneVideo({ slug: `video-${i}`, titre: `Vidéo ${i}` }));
  return {
    videosPubliees: async () => videos,
    videoParSlug: async (s: string) => videos.find((v) => v.slug === s) ?? null,
  };
});

import type { Metadata } from "next";
import { mesurer, type Mesure, type PageMesuree } from "../geo-seo-confiance/pages";

const LEGALES: PageMesuree[] = [
  {
    chemin: "/mentions-legales",
    module: () => import("../../../../src/app/[locale]/mentions-legales/page"),
  },
  {
    chemin: "/conditions-generales",
    module: () => import("../../../../src/app/[locale]/conditions-generales/page"),
  },
  {
    chemin: "/politique-confidentialite",
    module: () => import("../../../../src/app/[locale]/politique-confidentialite/page"),
  },
  { chemin: "/cookies", module: () => import("../../../../src/app/[locale]/cookies/page") },
  { chemin: "/rgpd", module: () => import("../../../../src/app/[locale]/rgpd/page") },
  {
    chemin: "/reclamations",
    module: () => import("../../../../src/app/[locale]/reclamations/page"),
  },
  {
    chemin: "/reglement-interieur",
    module: () => import("../../../../src/app/[locale]/reglement-interieur/page"),
  },
  {
    chemin: "/politique-deplacement",
    module: () => import("../../../../src/app/[locale]/politique-deplacement/page"),
  },
];
const APPORTEURS: PageMesuree[] = [
  {
    chemin: "/devenir-commercial-ia",
    module: () => import("../../../../src/app/[locale]/devenir-commercial-ia/page"),
  },
  {
    chemin: "/devenir-commercial-ia/candidature",
    module: () => import("../../../../src/app/[locale]/devenir-commercial-ia/candidature/page"),
  },
  {
    chemin: "/apporteur-affaires",
    module: () => import("../../../../src/app/[locale]/apporteur-affaires/page"),
  },
];
const GUIDES: PageMesuree[] = [
  { chemin: "/guides", module: () => import("../../../../src/app/[locale]/guides/page") },
];
const VIDEOS: PageMesuree[] = [
  { chemin: "/videos", module: () => import("../../../../src/app/[locale]/videos/page") },
  {
    chemin: "/videos/theme/automatisation",
    module: () => import("../../../../src/app/[locale]/videos/theme/[theme]/page"),
    params: { theme: "automatisation" },
  },
];

const mesures = new Map<string, Mesure>();
const canoniques = new Map<string, unknown>();
beforeAll(async () => {
  for (const p of [...LEGALES, ...APPORTEURS, ...GUIDES, ...VIDEOS]) {
    mesures.set(p.chemin, await mesurer(p));
    const m = (await p.module()) as { generateMetadata: (x: never) => Promise<Metadata> };
    const params = Promise.resolve({ locale: "fr", ...p.params });
    canoniques.set(p.chemin, (await m.generateMetadata({ params } as never)).alternates?.canonical);
  }
}, 120_000);

const de = (pages: readonly PageMesuree[]) => pages.map((p) => mesures.get(p.chemin)!);
const PAGE_WEB = ["WebPage", "CollectionPage"];
const pagesWeb = (m: Mesure) => m.noeuds.filter((n) => PAGE_WEB.includes(String(n["@type"])));

/** Règles communes : titre et description uniques et bornés, un h1, canonique vers soi, images décrites, FAQ visible. */
function reglesCommunes(m: Mesure, description = 155) {
  expect(m.titre.length, `${m.chemin} : titre`).toBeLessThanOrEqual(60);
  expect(m.titre, m.chemin).not.toBe("");
  expect(m.description.length, `${m.chemin} : description`).toBeLessThanOrEqual(description);
  expect(m.description, m.chemin).not.toBe("");
  expect(m.h1, m.chemin).toHaveLength(1);
  expect(String(canoniques.get(m.chemin)), m.chemin).toBe(`/fr${m.chemin}`);
  expect(m.imagesMuettes, m.chemin).toEqual([]);
  expect(m.questionsInvisibles, m.chemin).toEqual([]);
  expect(
    m.noeuds.filter((n) => n["@type"] === "BreadcrumbList"),
    m.chemin,
  ).toHaveLength(1);
}

/** Le JSON-LD de la page désigne la réponse courte, et chaque passage désigné existe dans le HTML. */
function reponseCourte(m: Mesure) {
  expect(m.bref, m.chemin).toHaveLength(1);
  const [page, ...reste] = pagesWeb(m);
  expect(reste, m.chemin).toEqual([]);
  const cibles = (page?.["speakable"] as { cssSelector?: string[] } | undefined)?.cssSelector ?? [];
  expect(cibles, m.chemin).toContain("[data-en-bref]");
  const doc = new DOMParser().parseFromString(m.html, "text/html");
  for (const c of cibles) expect(doc.querySelector(c), `${m.chemin} : ${c}`).not.toBeNull();
}

it("titres et descriptions uniques entre les pages du lot", () => {
  const tout = [...mesures.values()];
  expect(new Set(tout.map((m) => m.titre)).size).toBe(tout.length);
  expect(new Set(tout.map((m) => m.description)).size).toBe(tout.length);
});

describe("pages légales", () => {
  it("règles communes, réponse courte désignée, au moins trois liens internes hors fil", () => {
    for (const m of de(LEGALES)) {
      reglesCommunes(m);
      reponseCourte(m);
      expect(m.liens.filter((l) => l !== "/fr").length, m.chemin).toBeGreaterThanOrEqual(3);
    }
  });

  it("RGPD et politique de déplacement ont leur nœud WebPage, à leur propre adresse", () => {
    for (const chemin of ["/rgpd", "/politique-deplacement"]) {
      const [page] = pagesWeb(mesures.get(chemin)!);
      expect(page?.["url"]).toBe(`https://axion-ia.com/fr${chemin}`);
    }
  });
});

describe("apporteurs", () => {
  it("pages indexées : règles communes et réponse courte", () => {
    for (const m of de(APPORTEURS)) {
      expect(m.indexee, m.chemin).toBe(true);
      reglesCommunes(m);
      reponseCourte(m);
    }
  });

  it("pages privées du tunnel : aucun tiret long dans l'onglet, toujours noindex", async () => {
    const modules = [
      await import("../../../../src/app/[locale]/apporteur-affaires/commissions/page"),
      await import("../../../../src/app/[locale]/apporteur-affaires/video/merci/page"),
    ];
    for (const m of modules) {
      const meta = await m.generateMetadata({ params: Promise.resolve({ locale: "fr" }) } as never);
      expect((meta.title as { absolute: string }).absolute).toMatch(/ · Axion-IA\.com$/);
      expect(JSON.stringify(meta.title)).not.toContain("—");
      expect(meta.robots).toMatchObject({ index: false });
    }
  });
});

describe("guides", () => {
  it("liste : règles communes et réponse courte de deux phrases", () => {
    const [m] = de(GUIDES);
    reglesCommunes(m!);
    reponseCourte(m!);
    expect(m!.phrasesBref).toBe(2);
  });
});

describe("vidéos", () => {
  // Thème : description de 158 caractères, écrite dans `src/content/videos` (hors du lot, notée au relevé).
  it("galerie et thème : règles communes, avec des vidéos d'exemple", () => {
    for (const m of de(VIDEOS)) reglesCommunes(m, 158);
  });
});
