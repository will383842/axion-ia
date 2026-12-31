// @vitest-environment node
/**
 * Lots L4 + L5 — le hub nu `/fr/galerie` est un sommaire par thème : un H1, des H2 par thème dans
 * l'ordre de `THEMES`, des H3 par tâche et par région, un lien « voir tout » par section,
 * jamais de lien vers `/appel`, Grenoble listée comme les autres villes, aucun composant client.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn(), groupBy: vi.fn() }));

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
  default: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt, src, priority }: { alt: string; src: string; priority?: boolean }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} src={src} {...(priority ? { "data-priority": "high" } : {})} />
  ),
}));

import { THEMES, VITRINES } from "@/content/galerie/classement";
import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";
import { IMAGES_FAITES_PAR_IA } from "@/content/galerie/images-ia";
import { estPhotoDuFondateur } from "@/content/galerie/photos-fondateur";
import GalleryIndexPage from "../page";
import { buildQueryString } from "../filtres";
import { HUB_GENERAL_FR, TITRES_SECTIONS } from "../hub-contenu";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

const refonte = vi.hoisted(() => ({ nouvelle: false }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => refonte.nouvelle,
  avecApercu: (_: string, meta: unknown) => meta,
}));

const decoder = (html: string): string =>
  html
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');

function image(slug: string, extra: Record<string, unknown> = {}) {
  return {
    id: `id-${slug}`,
    filePath: `images/${slug}.webp`,
    width: 1024,
    height: 1024,
    fileHash: "h",
    module: "implementations",
    targetCity: null,
    geoPlacename: null,
    lqipDataUri: null,
    copyrightHolder: null,
    licenseType: null,
    licenseUrl: null,
    publishedAt: new Date("2026-01-01"),
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    translations: [{ slug, title: `Titre ${slug}`, alt: `Alt ${slug}`, description: null }],
    ...extra,
  };
}

const VILLES = [
  image("axion-ia-ville-lyon", {
    module: "ville",
    targetCity: "Lyon",
    geoPlacename: "Lyon, France",
  }),
  image("axion-ia-ville-paris-1", {
    module: "ville",
    targetCity: "Paris",
    geoPlacename: "Paris, France",
  }),
  image("axion-ia-ville-paris-2", {
    module: "ville",
    targetCity: "Paris",
    geoPlacename: "Paris, France",
  }),
  image("axion-ia-ville-grenoble", {
    module: "ville",
    targetCity: "Grenoble",
    geoPlacename: "Grenoble, France",
  }),
];

/** Tous les nœuds `ImageObject` d'un JSON-LD, à toute profondeur. */
function images(n: unknown): Record<string, unknown>[] {
  if (!n || typeof n !== "object") return [];
  const o = n as Record<string, unknown>;
  const ici = o["@type"] === "ImageObject" ? [o] : [];
  return [...ici, ...Object.values(o).flatMap(images)];
}

async function rendre(): Promise<string> {
  return decoder(
    renderToStaticMarkup(
      (await GalleryIndexPage({
        params: Promise.resolve({ locale: "fr" as const }),
        searchParams: Promise.resolve({}),
      })) as ReactNode,
    ),
  );
}

function charger(vitrines: unknown[] = [], villes: unknown[] = VILLES) {
  bd.findMany.mockImplementation(async (arg: { where?: { module?: string }; select?: unknown }) => {
    if (arg.where?.module === "ville") return villes;
    if (arg.where?.module === "implementations") return [];
    return vitrines;
  });
  bd.groupBy.mockResolvedValue([
    { module: "interventions", _count: { _all: 23 } },
    { module: "audits", _count: { _all: 19 } },
    { module: "un-a-un", _count: { _all: 10 } },
    { module: "implementations", _count: { _all: 80 } },
    { module: "ville", _count: { _all: 3 } },
    { module: "graphique", _count: { _all: 5 } },
    { module: "proposition", _count: { _all: 7 } },
    { module: "logo", _count: { _all: 9 } },
  ]);
}

beforeEach(() => {
  bd.findMany.mockReset();
  bd.count.mockReset().mockResolvedValue(0);
  bd.groupBy.mockReset();
  charger();
});

describe("données structurées du hub servi (refonte 2027)", () => {
  it("ni Organization ni WebSite : le layout les déclare déjà", async () => {
    refonte.nouvelle = true;
    try {
      const html = await rendre();
      expect(html).toContain('"CollectionPage"');
      expect(html).not.toContain('"@type":"Organization","@id"');
      expect(html).not.toContain('"@type":"WebSite"');
    } finally {
      refonte.nouvelle = false;
    }
  });
});

describe("hub nu en sections", () => {
  it("un seul H1, aucun saut de niveau, aucune H4", async () => {
    const html = await rendre();
    const niveaux = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    expect(niveaux.filter((n) => n === 1)).toHaveLength(1);
    expect(niveaux).not.toContain(4);
    expect(niveaux[0]).toBe(1);
    niveaux.forEach((n, i) => {
      if (i > 0) expect(n - (niveaux[i - 1] as number)).toBeLessThanOrEqual(1);
    });
  });

  it("une H2 par rubrique, dans l'ordre de THEMES, et une H3 par tâche", async () => {
    const html = await rendre();
    const h2 = [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => m[1]);
    const attenduH2 = [
      ...THEMES.filter((t) => ["interventions", "audits", "un-a-un"].includes(t.module)).map(
        (t) => t.titre,
      ),
      TITRES_SECTIONS.miseEnPlace,
      ...THEMES.filter((t) => ["graphique", "proposition", "logo"].includes(t.module)).map(
        (t) => t.titre,
      ),
      TITRES_SECTIONS.villes,
      TITRES_SECTIONS.offres,
      TITRES_SECTIONS.faq,
    ];
    expect(h2).toEqual(attenduH2);
    const h3 = [...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((m) => m[1]);
    for (const t of THEMES.filter((x) => x.module === "implementations")) {
      expect(h3).toContain(t.titre);
    }
    // L'ordre des tâches suit celui de THEMES.
    const ordre = THEMES.filter((x) => x.module === "implementations").map((t) =>
      h3.indexOf(t.titre),
    );
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
  });

  it("chaque section a un lien « voir tout » vers une URL valide de buildQueryString", async () => {
    const html = await rendre();
    const liens = new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]));
    for (const t of THEMES.filter((x) => x.module !== "ville")) {
      const voirTout = `/fr/galerie${buildQueryString({ module: t.module, ...(t.theme ? { theme: t.theme } : {}) })}`;
      if (t.module === "implementations") {
        // Aucune image classée dans cette base de test : le lien de la tâche n'est posé que si N > 0.
        continue;
      }
      expect(liens, voirTout).toContain(voirTout);
    }
    expect(liens).toContain("/fr/galerie?module=implementations");
  });

  it("le sommaire « Parcourir par thème » renvoie à des ancres qui existent", async () => {
    const html = await rendre();
    expect(html).toContain('aria-label="Parcourir par thème"');
    const nav = /<nav aria-label="Parcourir par thème".*?<\/nav>/s.exec(html)?.[0] ?? "";
    const ancres = [...nav.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(ancres.length).toBeGreaterThanOrEqual(8);
    for (const a of ancres) expect(html).toContain(`id="${a}"`);
  });

  it("aucun lien vers /appel ; le contact passe par /fr/contact et /fr/journee-ia", async () => {
    const html = await rendre();
    expect(html).not.toMatch(/href="[^"]*\/appel/);
    expect(html).toContain('href="/fr/contact"');
    expect(html).toContain('href="/fr/journee-ia"');
  });

  it("Grenoble est liée à sa fiche, sous sa région, quand la base en renvoie une image", async () => {
    const html = await rendre();
    const region = /<section id="ville-auvergne-rhone-alpes".*?<\/section>/s.exec(html)?.[0] ?? "";
    expect(region).toContain('<a href="/fr/galerie/axion-ia-ville-grenoble">Grenoble</a>');
  });

  it("aucun « généré par IA »", async () => {
    expect((await rendre()).toLowerCase()).not.toMatch(/g[ée]n[ée]r[ée]e? par (l')?ia/);
  });

  it("le H1 et l'introduction sont ceux du texte existant", async () => {
    const html = await rendre();
    expect(html).toContain(`>${HUB_GENERAL_FR.h1}</h1>`);
    expect(html).toContain(HUB_GENERAL_FR.intro);
  });

  it("aucune requête de page : le hub nu n'est plus paginé", async () => {
    const html = await rendre();
    expect(html).not.toContain('aria-label="Pagination"');
    for (const [arg] of bd.findMany.mock.calls) expect(arg.skip).toBeUndefined();
  });

  it("sans base (stub de build) : titres et textes rendus, sections vides, aucune erreur", async () => {
    bd.findMany.mockReset().mockResolvedValue([]);
    bd.groupBy.mockReset().mockResolvedValue([]);
    const html = await rendre();
    expect(html).toContain(HUB_GENERAL_FR.h1);
    expect(html).toContain(TITRES_SECTIONS.villes);
    expect(html).toContain(">0 image · licence CC BY 4.0, hors logos et images réservées");
  });

  it("les images réservées ne comptent pas parmi les images libres", async () => {
    // 156 images par rubrique, dont 9 logos (cf. `charger`) : 147 hors logos.
    bd.count.mockResolvedValue(7);
    expect(await rendre()).toContain(
      ">140 images · licence CC BY 4.0, hors logos et images réservées",
    );
    const [arg] = bd.count.mock.calls[0] as [{ where: { AND: unknown[] } }];
    expect(JSON.stringify(arg.where)).toContain("axion-ia-williams-jullin-reunion-dirigeant");
  });

  it("les images faites par IA ne comptent pas parmi les images sous CC BY", async () => {
    type Condition = {
      slug?: { in: string[] };
      translations?: { some: { slug: { in: string[] } } };
    };
    const slugs = IMAGES_FAITES_PAR_IA.map((i) => i.slug);
    // Base en mémoire : autant de fiches que d'images faites par IA, toutes en CC BY en base.
    bd.count.mockImplementation(async (arg: { where: { AND: Array<{ OR?: Condition[] }> } }) => {
      const ou = arg.where.AND.flatMap((c) => c.OR ?? []);
      return slugs.filter((s) => ou.some((c) => c.slug?.in.includes(s))).length;
    });
    expect(await rendre()).toContain(`>${147 - slugs.length} images · licence CC BY 4.0`);
    // Le slug d'une image peut n'être que dans sa traduction : elle est écartée aussi.
    const ou = bd.count.mock.calls[0]![0].where.AND.flatMap(
      (c: { OR?: Condition[] }) => c.OR ?? [],
    );
    expect(ou).toContainEqual({ translations: { some: { slug: { in: slugs } } } });
  });

  it("JSON-LD du hub : une photo du fondateur, en cc-by-4.0 en base, n'a aucune licence libre", async () => {
    const theme = THEMES.find((t) =>
      VITRINES[t.cle]?.some((s) => estPhotoDuFondateur({ slug: s })),
    );
    const slug = VITRINES[theme!.cle]!.find((s) => estPhotoDuFondateur({ slug: s }))!;
    const temoin = VITRINES[theme!.cle]!.find((s) => !estPhotoDuFondateur({ slug: s }))!;
    const ligne = { module: theme!.module, licenseType: "cc-by-4.0" };
    charger([image(slug, ligne), image(temoin, ligne)]);
    const html = await rendre();
    const noeuds = [
      ...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs),
    ].flatMap((m) => images(JSON.parse(m[1]!)));
    const du = (s: string) => noeuds.filter((n) => String(n["contentUrl"]).includes(`/${s}.`));
    expect(du(slug).length).toBeGreaterThan(0);
    for (const n of du(slug)) {
      expect(n["license"]).toBe(urlLicenceDesImages());
      expect(n["acquireLicensePage"]).toBe(urlContactLicenceImages());
      expect(JSON.stringify(n)).not.toMatch(/creativecommons/i);
      expect(n["copyrightNotice"]).toContain("Tous droits réservés");
    }
    // Témoin : une image ordinaire de la même rubrique garde sa licence.
    expect(du(temoin).some((n) => "license" in n)).toBe(true);
  });

  it("une seule image prioritaire : la première vitrine", async () => {
    const premiere = (VITRINES["formations-ateliers"] as string[])[0] as string;
    const seconde = (VITRINES["formations-ateliers"] as string[])[1] as string;
    charger([
      image(premiere, { module: "interventions" }),
      image(seconde, { module: "interventions" }),
    ]);
    const html = await rendre();
    expect(html.match(/data-priority="high"/g) ?? []).toHaveLength(1);
  });
});

describe("images masquées (noindex) : retirées du hub", () => {
  it("toutes les requêtes du hub écartent les images masquées par leur slug", async () => {
    await rendre();
    // La recherche des fiches `noindex` (textes seuls, rien d'affiché) n'est pas une requête de liste.
    const listes = bd.findMany.mock.calls.filter(
      ([a]) => !a.select?.translations?.select?.description,
    );
    const requetes = [...listes, ...bd.groupBy.mock.calls];
    expect(requetes.length).toBeGreaterThanOrEqual(4);
    const masques = IMAGES_MASQUEES.map((i) => i.slug);
    for (const [arg] of requetes) {
      const json = JSON.stringify(arg.where.AND);
      expect(json).toContain(masques[0] as string);
      expect(json).toContain(masques[masques.length - 1] as string);
    }
  });
});

describe("fiches noindex : jamais liées depuis le hub", () => {
  it("chaque requête de liste et de décompte écarte leurs identifiants", async () => {
    // La recherche des fiches rend ces deux-là sans texte : leurs fiches sont `noindex`.
    charger([image("sans-texte-a"), image("sans-texte-b")]);
    await rendre();
    const listes = bd.findMany.mock.calls.filter(
      ([a]) => !a.select?.translations?.select?.description,
    );
    const requetes = [...listes, ...bd.groupBy.mock.calls, ...bd.count.mock.calls];
    expect(requetes.length).toBeGreaterThanOrEqual(5);
    for (const [arg] of requetes) {
      expect(arg.where.AND).toContainEqual({
        id: { notIn: ["id-sans-texte-a", "id-sans-texte-b"] },
      });
    }
  });
});

describe("villes rangées par région (L5)", () => {
  it("une H3 par région avec des villes, ordre du site, « Paris (2 images) » sans doublon", async () => {
    const html = await rendre();
    const h3 = [...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((m) => m[1]);
    expect(h3.indexOf("Île-de-France")).toBeGreaterThan(-1);
    expect(h3.indexOf("Île-de-France")).toBeLessThan(h3.indexOf("Auvergne-Rhône-Alpes"));
    expect(html).toContain(">Paris (2 images)</a>");
    expect(html.match(/>Paris/g)).toHaveLength(1);
    expect(html).toContain(">Lyon</a>");
    expect(html).toContain('href="/fr/galerie?module=ville&region=ile-de-france"');
  });
});

describe("photos du fondateur dans la galerie", () => {
  it("la vignette porte le titre et le texte alternatif de sa fiche, jamais l'accroche de la base", async () => {
    const connus = Object.values(VITRINES)
      .flat()
      .filter((slug) => slug in TEXTES_PHOTOS_FONDATEUR);
    expect(connus.length).toBeGreaterThan(0);
    charger(connus.map((slug) => image(slug)));
    const html = await rendre();
    for (const slug of connus) {
      expect(html, slug).toContain(TEXTES_PHOTOS_FONDATEUR[slug]!.title);
      expect(html, slug).toContain(TEXTES_PHOTOS_FONDATEUR[slug]!.alt);
      expect(html, slug).not.toContain(`Titre ${slug}`);
    }
  });
});
