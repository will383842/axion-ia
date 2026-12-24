// @vitest-environment node
/**
 * IMAGES-152 : une image faite par IA (liste fermée `images-ia`) n'annonce AUCUNE licence : ni CC BY,
 * ni « tous droits réservés », ni « © ». Le crédit, la mention IA et le téléchargement restent.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  findFirst: vi.fn(),
  nouvelle: false,
  ligne: (): unknown => null,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst },
    imageAsset: { findMany: async () => [], findFirst: async () => bd.ligne() },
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

/** Octets servis à la place du fichier du dépôt, quand un test le demande. */
let fichierForce: Buffer | null = null;
vi.mock("node:fs/promises", async (original) => {
  const reel = await original<typeof import("node:fs/promises")>();
  const readFile = async (...a: Parameters<typeof reel.readFile>) =>
    fichierForce ?? reel.readFile(...a);
  return { ...reel, default: { ...reel, readFile }, readFile };
});

import ImageDetailPublicPage from "../page";
import { GET } from "../telecharger/route";
import { GrilleImages2027 } from "../../_v2027/commun";
import { codeIntegration } from "@/components/galerie/EmbedCodeButton";
import { GalleryGrid } from "@/components/galerie/GalleryGrid";
import { PressImageCarousel } from "@/components/sections/PressImageCarousel";
import { IMAGES_FAITES_PAR_IA, SOURCE_NUMERIQUE_IA } from "@/content/galerie/images-ia";
import {
  estSousDroitsReserves,
  estSousLicenceLibre,
  LICENCE_NON_ANNONCEE,
  licenceAffichee,
} from "@/server/image-bank/droits-reserves";
import { proprietesLicence } from "@/server/image-bank/services/image-seo.service";
import { imageWatermarkService } from "@/server/image-bank/services/image-watermark.service";
import { lireXmpWebp, retirerExifWebp } from "@/server/image-bank/xmp-webp";
import { analyserFiche } from "../../../../../../scripts/image-bank/controle-en-ligne.mjs";

const IA = "axion-ia-connexion-outils-crm-erp-ia-automatisation-donnees";
const ORDINAIRE = "atelier-ordinaire";
const ANNONCE = /CC[ -]BY|creativecommons|©|tous droits réservés|librement/i;

function traduction(slug: string) {
  return {
    slug,
    languageCode: "fr",
    isPublished: true,
    title: "Des outils reliés entre eux",
    alt: "Des outils reliés",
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
      { question: "Que montre-t-elle ?", reponse: "Des outils reliés." },
    ],
    image: {
      id: "img-ia",
      slug,
      filePath: `images/${IA}.webp`,
      avifPath: null,
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1280,
      height: 720,
      fileFormat: "webp",
      fileSize: 123456,
      module: "audits",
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

function lignePour(slug: string, image: Record<string, unknown> = {}) {
  const t = traduction(slug);
  bd.findFirst.mockResolvedValue(t);
  bd.ligne = () => ({ ...t.image, ...image, translations: [{ slug }] });
  return t;
}

async function page(slug: string, nouvelle: boolean) {
  lignePour(slug);
  bd.nouvelle = nouvelle;
  const html = renderToStaticMarkup(
    (await ImageDetailPublicPage({
      params: Promise.resolve({ locale: "fr" as const, slug }),
    })) as ReactNode,
  );
  return html.replace(/<span class="nw">([^<]*)<\/span>/g, "$1").replace(/\u00a0/g, " ");
}

const sansScripts = (html: string) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "");

beforeEach(() => bd.findFirst.mockReset());

describe("la règle", () => {
  it("toute la liste : aucune licence, ni libre ni réservée", () => {
    expect(IMAGES_FAITES_PAR_IA.length).toBe(20);
    for (const { slug } of IMAGES_FAITES_PAR_IA) {
      const image = { slug, licenseType: "cc-by-4.0" };
      expect(licenceAffichee(image), slug).toBe(LICENCE_NON_ANNONCEE);
      expect(estSousLicenceLibre(image), slug).toBe(false);
      expect(estSousDroitsReserves({ licenseType: licenceAffichee(image) }), slug).toBe(false);
    }
    expect(licenceAffichee({ slug: "traduit", slugCanonique: IA })).toBe(LICENCE_NON_ANNONCEE);
  });

  it("une autre image reste en CC BY 4.0", () => {
    expect(licenceAffichee({ slug: ORDINAIRE, licenseType: "cc-by-4.0" })).toBe("cc-by-4.0");
    expect(estSousLicenceLibre({ slug: ORDINAIRE, licenseType: "cc-by-4.0" })).toBe(true);
  });
});

describe.each([false, true])("fiche d'une image IA (refonte : %s)", (nouvelle) => {
  it("crédit et mention IA, ni licence ni ©, téléchargement gardé", async () => {
    const html = await page(IA, nouvelle);
    const visible = sansScripts(html);
    expect(visible).toContain("Image créée avec une intelligence artificielle");
    expect(visible).toContain("Crédit : Axion-IA.com");
    expect(visible).toContain("Télécharger JPG");
    expect(visible).not.toMatch(ANNONCE);
    expect(visible).not.toContain("Axion IA SAS — ");
    expect(visible).toContain("Puis-je réutiliser cette image ?");
    expect(visible).toContain("Aucune licence de réutilisation n&#x27;est annoncée");
    expect(visible).not.toMatch(/Oui[,.] (sous|Elle)/);
  });

  it("JSON-LD : crédit, créateur et origine ; ni licence, ni titulaire, ni ©", async () => {
    const html = await page(IA, nouvelle);
    const noeuds = [
      ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ].flatMap((m) => {
      const j = JSON.parse(m[1]!) as Record<string, unknown>;
      return (j["@graph"] as Record<string, unknown>[] | undefined) ?? [j];
    });
    const image = noeuds.find((n) => n["@type"] === "ImageObject")!;
    expect(image.creditText).toBe("Axion-IA.com");
    expect(image.creator).toBeTruthy();
    expect(image.digitalSourceType).toBe(SOURCE_NUMERIQUE_IA);
    for (const cle of [
      "license",
      "acquireLicensePage",
      "copyrightNotice",
      "copyrightHolder",
      "copyrightYear",
    ]) {
      expect(image, cle).not.toHaveProperty(cle);
    }
  });
});

describe("case « Crédit » des détails", () => {
  it("image ordinaire : la ligne de crédit, la raison sociale reste dans la phrase ©", async () => {
    const html = sansScripts(await page(ORDINAIRE, true));
    expect(html).toMatch(/<dt>Crédit<\/dt><dd>Axion-IA\.com<\/dd>/);
    expect(html).toContain("© 2026 Axion IA SAS");
    expect(html).toContain("CC BY 4.0");
    // « Axion IA SAS » n'est pas répété dans une case « Auteur ».
    expect(html).not.toContain("<dt>Auteur</dt>");
  });
});

it("listes (JSON-LD du hub) : même règle que la fiche", () => {
  const image = {
    id: "i",
    slug: IA,
    copyrightHolder: null,
    licenseType: "cc-by-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    publishedAt: new Date("2026-01-01"),
    updatedAt: null,
    createdAt: new Date("2026-01-01"),
  };
  const p = proprietesLicence({ image, locale: "fr", pageUrl: "u", organizationId: "o" });
  expect(Object.keys(p).sort()).toEqual(["creator", "creditText"]);
});

it("badges des listes et code d'intégration : aucune licence", () => {
  const t = traduction(IA);
  const liste = [{ ...t.image, translations: [t] }] as never;
  for (const html of [
    renderToStaticMarkup(<GrilleImages2027 images={liste} />),
    renderToStaticMarkup(<GalleryGrid images={liste} locale="fr" variant="compact" />),
    renderToStaticMarkup(<PressImageCarousel images={liste} locale="fr" />),
  ]) {
    expect(html).not.toContain("CC BY");
  }
  const code = codeIntegration({
    imageUrl: "u",
    pageUrl: "p",
    alt: "a",
    image: { slug: IA, licenseType: "cc-by-4.0" },
  });
  expect(code).toContain('<small>Image: <a href="p">Axion-IA.com</a></small>');
});

async function telecharger(query: string) {
  const res = await GET(
    new Request(`https://axion-ia.com/fr/galerie/${IA}/telecharger${query}`) as never,
    { params: Promise.resolve({ locale: "fr" as const, slug: IA }) },
  );
  expect(res.status).toBe(200);
  const octets = Buffer.from(await res.arrayBuffer());
  return { octets, meta: await sharp(octets).metadata() };
}

describe("fichier remis", () => {
  it.each(["?format=jpeg", "?format=webp", "?watermark=false"])(
    "%s : crédit et source, ni CC BY ni ©",
    async (query) => {
      lignePour(IA);
      const { meta } = await telecharger(query);
      const xmp = meta.xmp!.toString("utf8");
      expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
      expect(xmp).toContain(`<photoshop:Source>https://axion-ia.com/fr/galerie/${IA}<`);
      expect(xmp).not.toMatch(/creativecommons|CC BY|©|CopyrightOwner|WebStatement|UsageTerms/);
      expect(meta.exif).toBeUndefined();
    },
  );

  it("filigrane : le crédit seul", async () => {
    const filigrane = vi.spyOn(imageWatermarkService, "apply");
    lignePour(IA, { watermarkEnabled: true });
    await telecharger("");
    expect(filigrane.mock.calls[0]![1]?.text).toBe("Axion-IA.com");
    filigrane.mockRestore();
  });

  it("un WebP source avec « © » en EXIF : le fichier remis ne le porte plus", async () => {
    fichierForce = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "red" },
    })
      .withExif({ IFD0: { Copyright: "© 2026 X" } })
      .webp()
      .toBuffer();
    try {
      lignePour(IA);
      const { meta } = await telecharger("?format=webp");
      expect(meta.exif).toBeUndefined();
    } finally {
      fichierForce = null;
    }
  });

  it("un ancien WebP dont l'EXIF porte « © » perd ce bloc, sans changer un pixel", async () => {
    const avec = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "red" },
    })
      .withExif({ IFD0: { Copyright: "© 2026 X" } })
      .webp()
      .toBuffer();
    const sans = retirerExifWebp(avec);
    expect((await sharp(sans).metadata()).exif).toBeUndefined();
    expect(await sharp(sans).raw().toBuffer()).toEqual(await sharp(avec).raw().toBuffer());
    expect(retirerExifWebp(sans)).toEqual(sans);
  });
});

describe("contrôle en ligne des fiches", () => {
  const fiche = (image: Record<string, unknown>) =>
    analyserFiche({
      url: "https://axion-ia.com/fr/galerie/x",
      statut: 200,
      robotsEnTete: null,
      robotsTxt: null,
      html: `<script type="application/ld+json">${JSON.stringify({
        "@type": "ImageObject",
        "@id": "https://axion-ia.com/fr/galerie/x#image",
        contentUrl: "https://axion-ia.com/i.webp",
        name: "n",
        description: "d",
        width: 1,
        height: 1,
        creator: { name: "c" },
        ...image,
      })}</script>`,
    }).filter((p: { code: string }) => p.code === "image-object");

  it("n'exige pas de « © » d'une image IA sans licence, mais toujours des autres", () => {
    expect(fiche({ digitalSourceType: SOURCE_NUMERIQUE_IA })).toEqual([]);
    expect(fiche({})).toHaveLength(1);
    expect(fiche({ digitalSourceType: SOURCE_NUMERIQUE_IA, license: "l" })).toHaveLength(1);
  });
});

it("ecrire-xmp ne repose jamais la CC BY sur une image IA", () => {
  const dir = mkdtempSync(join(tmpdir(), "xmp-ia-"));
  try {
    const fichier = join(dir, `${IA}.webp`);
    copyFileSync(join(process.cwd(), "public", "images", `${IA}.webp`), fichier);
    const avant = readFileSync(fichier);
    expect(lireXmpWebp(avant)).not.toMatch(/creativecommons|©/);
    execFileSync(
      join(process.cwd(), "node_modules", ".bin", "tsx"),
      ["scripts/image-bank/ecrire-xmp.mts", `--dir=${dir}`, "--appliquer", "--annee=2026"],
      { stdio: "pipe" },
    );
    expect(readFileSync(fichier)).toEqual(avant);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);
