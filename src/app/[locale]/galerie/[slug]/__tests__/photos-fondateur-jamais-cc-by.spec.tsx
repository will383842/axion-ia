// @vitest-environment node
/**
 * Photos du fondateur encore en `cc-by-4.0` en base : la page (deux gabarits), la FAQ, le JSON-LD,
 * les fichiers téléchargés et les badges disent « tous droits réservés », jamais CC BY.
 * Une image ordinaire garde sa licence CC BY, un logo ne change pas.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  nouvelle: false,
  ligne: (): unknown => null,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst },
    imageAsset: { findMany: bd.findMany, findFirst: async () => bd.ligne() },
    imageDownloadLog: { create: async () => ({}) },
    $executeRaw: async () => 1,
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...reste }: { href: string; children?: ReactNode }) => (
    <a href={href} {...reste}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
  getImageProps: () => ({ props: { srcSet: "/_next/image?url=x&w=640 640w", sizes: "100vw" } }),
}));
vi.mock("react-dom", () => ({ default: { preload: vi.fn() }, preload: vi.fn() }));
vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({ isEnLocaleDisabled: () => true }));

/** Octets servis à la place du fichier du dépôt, quand un test le demande. */
let fichierForce: Buffer | null = null;
vi.mock("node:fs/promises", async (original) => {
  const reel = await original<typeof import("node:fs/promises")>();
  const readFile = async (...a: Parameters<typeof reel.readFile>) =>
    fichierForce ?? reel.readFile(...a);
  return { ...reel, default: { ...reel, readFile }, readFile };
});

import ImageDetailPublicPage from "../page";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => bd.nouvelle,
  avecApercu: (_: string, meta: unknown) => meta,
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, remaining: 9, resetAt: Date.now() + 1000 }),
}));
vi.mock("@/lib/client-ip", () => ({ ipDepuisEntetes: () => "127.0.0.1" }));
vi.mock("@/server/image-bank/utils/ip-hash", () => ({ hashImageBankIp: () => "h" }));
vi.mock("@/lib/galerie/filet-slug-g9-3", () => ({
  lireAvecFiletSlug: async (_l: string, s: string, lire: (s: string) => Promise<unknown>) => ({
    ligne: await lire(s),
    filet: false,
  }),
}));

import { GET } from "../telecharger/route";
import { MENTION_LOGO_DROITS_RESERVES } from "@/content/galerie/classement";
import { imageWatermarkService } from "@/server/image-bank/services/image-watermark.service";
import { GrilleImages2027 } from "../../_v2027/commun";
import { GalleryGrid as Grille } from "@/components/galerie/GalleryGrid";
import { PressImageCarousel } from "@/components/sections/PressImageCarousel";
import { SLUGS_PHOTOS_FONDATEUR } from "@/content/galerie/photos-fondateur";
import { estSousLicenceLibre, licenceAffichee } from "@/server/image-bank/droits-reserves";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

/** Les sept mises en situation annoncées à tort en CC BY. */
const SEPT = SLUGS_PHOTOS_FONDATEUR.filter((s) => s.startsWith("axion-ia-williams-jullin-")).filter(
  (s) => !s.endsWith("-salle-de-reunion"),
);
const ORDINAIRE = "atelier-ordinaire";
const LIBRE = /CC[ -]BY|creative\s*commons|librement/i;

function traduction(SLUG: string, module = "audits") {
  return {
    slug: SLUG,
    languageCode: "fr",
    isPublished: true,
    title: "Portrait en atelier | Axion-IA",
    alt: "Portrait en atelier",
    caption: null,
    description: "x".repeat(120),
    aiSummary: null,
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    faq: [
      { question: "Quelle licence ?", reponse: "Publiée sous licence CC BY 4.0, réutilisable." },
      { question: "Où ?", reponse: "À l'atelier." },
    ],
    image: {
      id: "img-res",
      slug: SLUG,
      filePath: `images/${SLUG}.webp`,
      avifPath: null,
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1280,
      height: 720,
      fileFormat: "webp",
      fileSize: 123456,
      module,
      subModule: null,
      copyrightHolder: "Axion IA SAS",
      licenseType: "cc-by-4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      sourceType: "photo",
      watermarkEnabled: false,
      aiModel: null,
      photographerName: null,
      photographerUrl: null,
      geoPlacename: null,
      geoPosition: null,
      geoRegion: null,
      targetCountries: null,
      targetCity: null,
      keywordsPrimary: null,
      keywordsSecondary: null,
      subjectOfType: null,
      subjectOfUrl: null,
      category: null,
      tags: [],
      publishedAt: new Date("2026-01-02T10:00:00Z"),
      updatedAt: new Date("2026-01-03T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
    },
  };
}

function lignePour(slug: string, module?: string) {
  const t = traduction(slug, module);
  bd.findFirst.mockResolvedValue(t);
  bd.ligne = () => ({ ...t.image, translations: [{ slug }] });
  return t;
}

async function page(slug: string, nouvelle: boolean, module?: string) {
  lignePour(slug, module);
  bd.nouvelle = nouvelle;
  const html = renderToStaticMarkup(
    (await ImageDetailPublicPage({
      params: Promise.resolve({ locale: "fr" as const, slug }),
    })) as ReactNode,
  );
  // La page protège la marque (`span.nw`) et les signes (espaces insécables) : on compare la phrase telle qu'elle se lit.
  return html.replace(/<span class="nw">([^<]*)<\/span>/g, "$1").replace(/\u00a0/g, " ");
}

async function telecharger(slug: string, format: "jpeg" | "webp") {
  lignePour(slug);
  const res = await GET(
    new Request(`https://axion-ia.com/fr/galerie/${slug}/telecharger?format=${format}`) as never,
    { params: Promise.resolve({ locale: "fr" as const, slug }) },
  );
  expect(res.status).toBe(200);
  const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
  return meta.xmp?.toString("utf8") ?? "";
}

beforeEach(() => {
  bd.findFirst.mockReset();
  bd.findMany.mockReset().mockResolvedValue([]);
});

// Écrits en dur : un slug retiré ou renommé dans la liste doit faire rougir.
it("la liste couvre les sept mises en situation", () => {
  expect(SEPT).toEqual([
    "axion-ia-williams-jullin-discussion-atelier-bureau",
    "axion-ia-williams-jullin-echange-atelier-ceramique",
    "axion-ia-williams-jullin-journee-ia-sante",
    "axion-ia-williams-jullin-plans-atelier-menuiserie",
    "axion-ia-williams-jullin-presentation-ia-controle-qualite-industrie",
    "axion-ia-williams-jullin-reunion-dirigeant",
    "axion-ia-williams-jullin-visite-atelier-industriel-tablette",
  ]);
});

describe("filigrane et slug traduit", () => {
  const slug = "axion-ia-williams-jullin-reunion-dirigeant";
  const traduit = "founder-meeting-with-a-manager";

  it("filigrane activé : il annonce les droits réservés, et le fichier aussi", async () => {
    const filigrane = vi.spyOn(imageWatermarkService, "apply");
    const t = lignePour(slug);
    bd.ligne = () => ({ ...t.image, watermarkEnabled: true, translations: [{ slug }] });
    const res = await GET(
      new Request(`https://axion-ia.com/fr/galerie/${slug}/telecharger`) as never,
      {
        params: Promise.resolve({ locale: "fr" as const, slug }),
      },
    );
    expect(res.status).toBe(200);
    expect(filigrane).toHaveBeenCalledOnce();
    expect(filigrane.mock.calls[0]![1]?.text).toMatch(/tous droits réservés/);
    const xmp = (await sharp(Buffer.from(await res.arrayBuffer())).metadata()).xmp?.toString(
      "utf8",
    );
    expect(xmp).toContain("Tous droits réservés");
    expect(xmp).not.toMatch(LIBRE);
    filigrane.mockRestore();
  });

  it.each([false, true])("slug traduit : page sans CC BY (refonte : %s)", async (nouvelle) => {
    const t = lignePour(traduit);
    bd.findFirst.mockResolvedValue({ ...t, image: { ...t.image, slug } });
    bd.nouvelle = nouvelle;
    const html = renderToStaticMarkup(
      (await ImageDetailPublicPage({
        params: Promise.resolve({ locale: "fr" as const, slug: traduit }),
      })) as ReactNode,
    );
    expect(html).toContain("Tous droits réservés");
    expect(html).not.toMatch(LIBRE);
    expect(html).toContain(`"license":"${urlLicenceDesImages()}"`);
    expect(html).toContain(`"acquireLicensePage":"${urlContactLicenceImages()}"`);
  });

  it("slug traduit : fichier téléchargé et badges sans CC BY", async () => {
    const t = lignePour(traduit);
    // Le fichier porte le nom de l'image, pas celui de la traduction.
    bd.ligne = () => ({
      ...t.image,
      slug,
      filePath: `images/${slug}.webp`,
      translations: [{ slug: traduit }],
    });
    const res = await GET(
      new Request(`https://axion-ia.com/fr/galerie/${traduit}/telecharger?format=jpeg`) as never,
      { params: Promise.resolve({ locale: "fr" as const, slug: traduit }) },
    );
    const xmp = (await sharp(Buffer.from(await res.arrayBuffer())).metadata()).xmp?.toString(
      "utf8",
    );
    expect(xmp).toContain("Tous droits réservés");
    expect(xmp).not.toMatch(LIBRE);
    const liste = [{ ...t.image, slug, translations: [t] }] as never;
    for (const html of [
      renderToStaticMarkup(<GrilleImages2027 images={liste} />),
      renderToStaticMarkup(<Grille images={liste} locale="fr" variant="compact" />),
      renderToStaticMarkup(<PressImageCarousel images={liste} locale="fr" />),
    ]) {
      expect(html).not.toMatch(LIBRE);
    }
  });
});

describe.each(SEPT)("%s, fichier illisible qui annonce « CC BY »", (slug) => {
  it("jamais servi", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const t = lignePour(slug);
    bd.ligne = () => ({ ...t.image, filePath: "images/illisible.webp", translations: [{ slug }] });
    fichierForce = Buffer.from("pas une image <dc:rights>CC BY 4.0</dc:rights>");
    const res = await GET(
      new Request(`https://axion-ia.com/fr/galerie/${slug}/telecharger`) as never,
      {
        params: Promise.resolve({ locale: "fr" as const, slug }),
      },
    );
    fichierForce = null;
    expect(res.status).toBe(422);
  });
});

describe.each(SEPT)("%s, en cc-by-4.0 en base", (slug) => {
  it.each([false, true])("page, FAQ et JSON-LD (refonte : %s)", async (nouvelle) => {
    const html = await page(slug, nouvelle);
    expect(html).toContain("Tous droits réservés");
    expect(html).toContain("Puis-je réutiliser cette image ?");
    expect(html).not.toMatch(LIBRE);
    expect(html).toContain(`"license":"${urlLicenceDesImages()}"`);
    expect(html).toContain(`"acquireLicensePage":"${urlContactLicenceImages()}"`);
  });

  // Les vrais fichiers de `public/images` portent encore un XMP « CC BY ».
  it.each(["jpeg", "webp"] as const)("fichier %s téléchargé", async (format) => {
    const xmp = await telecharger(slug, format);
    expect(xmp).toContain("Tous droits réservés");
    expect(xmp).not.toMatch(LIBRE);
    expect(xmp).not.toContain("WebStatement");
  });
});

describe("les autres images", () => {
  it.each([false, true])("une image ordinaire garde CC BY (refonte : %s)", async (nouvelle) => {
    const html = await page(ORDINAIRE, nouvelle);
    expect(html).toContain("CC BY 4.0");
    expect(html).toContain("Réutilisez cette image librement");
    expect(html).toContain("creativecommons.org/licenses/by/4.0");
    expect(html).toContain("acquireLicensePage");
  });

  it("un logo en cc-by-4.0 en base garde la règle des logos", () => {
    const logo = { slug: "logo-x", module: "logo", licenseType: "cc-by-4.0" };
    // Plus strict depuis l'assemblage des droits : un logo est réservé (usage de presse), jamais « libre ».
    expect(licenceAffichee(logo)).toBe("all-rights-reserved-press");
    expect(estSousLicenceLibre(logo)).toBe(false);
  });

  it("page d'un logo : aucune licence, mention du logo inchangée", async () => {
    const html = await page("logo-x", false, "logo");
    expect(html).toContain(MENTION_LOGO_DROITS_RESERVES);
    expect(html).toContain(`"license":"${urlLicenceDesImages()}"`);
    expect(html).toContain(`"acquireLicensePage":"${urlContactLicenceImages()}"`);
    expect(html).not.toMatch(/creativecommons/);
  });
});

describe("badges des listes", () => {
  const images = (slug: string) => {
    const t = traduction(slug);
    return [{ ...t.image, translations: [t] }] as never;
  };
  const rendus = (slug: string) => [
    renderToStaticMarkup(<GrilleImages2027 images={images(slug)} />),
    renderToStaticMarkup(<Grille images={images(slug)} locale="fr" variant="compact" />),
    renderToStaticMarkup(<PressImageCarousel images={images(slug)} locale="fr" />),
  ];

  it.each(SEPT)("%s : aucun badge CC BY", (slug) => {
    for (const html of rendus(slug)) expect(html).not.toMatch(LIBRE);
  });

  it("image ordinaire : badge gardé partout", () => {
    for (const html of rendus(ORDINAIRE)) expect(html).toContain("CC BY");
  });
});
