// @vitest-environment node
/**
 * Logos d'Axion IA : tous droits réservés. Sur la fiche d'un logo, ni CC BY, ni « réutilisez
 * librement », ni crédit, ni licence dans le JSON-LD ; les autres images gardent leur licence.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst },
    imageAsset: { findMany: bd.findMany },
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
  getImageProps: () => ({ props: { srcSet: "/_next/image?url=x&w=640 640w", sizes: "100vw" } }),
}));
vi.mock("react-dom", () => ({ default: { preload: vi.fn() }, preload: vi.fn() }));
vi.mock("@/components/galerie/GalleryGrid", () => ({ GalleryGrid: () => null }));
vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({ isEnLocaleDisabled: () => true }));

import ImageDetailPublicPage from "../page";
import { MENTION_LOGO_DROITS_RESERVES } from "@/content/galerie/classement";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

const refonte = vi.hoisted(() => ({ nouvelle: false }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => refonte.nouvelle,
  avecApercu: (_: string, meta: unknown) => meta,
}));

let SLUG = "axion-ia-logo-horizontal-fond-blanc";
let PARAMS = Promise.resolve({ locale: "fr" as const, slug: SLUG });

function traduction() {
  return {
    slug: SLUG,
    languageCode: "fr",
    isPublished: true,
    title: "Audit IA pour PME | Axion-IA",
    alt: "Audit IA pour une PME",
    caption: null,
    description: "x".repeat(120),
    aiSummary: null,
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    image: {
      id: "img-g96",
      filePath: "/images/audit-ia-pme.webp",
      avifPath: null,
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1280,
      height: 720,
      fileFormat: "webp",
      fileSize: 123456,
      module: "audits",
      subModule: null,
      copyrightHolder: "Axion-IA",
      licenseType: "CC BY 4.0",
      licenseUrl: null,
      sourceType: "ai_generated",
      aiModel: "Claude",
      photographerName: null,
      photographerUrl: null,
      geoPlacename: null,
      geoPosition: null,
      geoRegion: null,
      targetCountries: null,
      targetCity: null,
      keywordsPrimary: null,
      keywordsSecondary: null,
      subjectOfType: "Course",
      subjectOfUrl: "https://axion-ia.com/fr/audit",
      category: null,
      tags: [],
      publishedAt: new Date("2026-01-02T10:00:00Z"),
      updatedAt: new Date("2026-01-03T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
    },
  };
}

async function rendre(
  slug: string,
  module: string,
  licence = "CC BY 4.0",
  slugImage?: string,
): Promise<string> {
  SLUG = slug;
  PARAMS = Promise.resolve({ locale: "fr" as const, slug });
  const base = traduction();
  bd.findFirst.mockResolvedValue({
    ...base,
    image: { ...base.image, module, licenseType: licence, slug: slugImage ?? slug },
  });
  const html = renderToStaticMarkup((await ImageDetailPublicPage({ params: PARAMS })) as ReactNode);
  // La page protège la marque (`span.nw`, espaces insécables) : on compare la phrase telle qu'elle se lit.
  return html.replace(/<span class="nw">([^<]*)<\/span>/g, "$1").replace(/\u00a0/g, " ");
}

function noeudImage(html: string): Record<string, unknown> | undefined {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  const g = (JSON.parse(m?.[1] ?? "{}") as { "@graph": Array<Record<string, unknown>> })["@graph"];
  return g.find((n) => n["@type"] === "ImageObject");
}

beforeEach(() => {
  refonte.nouvelle = false;
  bd.findFirst.mockReset();
  bd.findMany.mockReset().mockResolvedValue([]);
});

describe("fiche d'un logo : tous droits réservés", () => {
  it("affiche la phrase et aucune mention de licence libre", async () => {
    const html = await rendre("axion-ia-logo-horizontal-fond-blanc", "logo");
    const visible = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");
    expect(visible).toContain(MENTION_LOGO_DROITS_RESERVES);
    expect(visible).not.toMatch(/CC BY/i);
    expect(visible).not.toMatch(/librement/i);
    expect(visible).not.toMatch(/creativecommons/i);
    expect(visible).not.toContain("Licence et citation");
    expect(visible).not.toContain("Source : ");
  });

  it("le JSON-LD ImageObject ne porte licence = mentions légales, acquisition = contact, crédit", async () => {
    const html = await rendre("axion-ia-logo-horizontal-fond-blanc", "logo");
    const image = noeudImage(html);
    expect(image).toBeDefined();
    expect(image?.license).toBe(urlLicenceDesImages());
    expect(image?.acquireLicensePage).toBe(urlContactLicenceImages());
    expect(image?.creditText).toBe("Axion-IA.com");
    expect(String(image?.copyrightNotice)).toContain("tous droits réservés");
    expect(JSON.stringify(image)).not.toMatch(/CC BY|creativecommons/i);
  });

  it("un slug du classement est reconnu même si le module en base n'est pas « logo »", async () => {
    const html = await rendre("axion-ia-icone-app-transparent", "autre");
    expect(noeudImage(html)?.license).toBe(urlLicenceDesImages());
  });
});

describe.each([
  ["fiche actuelle", false],
  ["fiche 2027", true],
])("logo au slug traduit, module absent, noté CC BY en base, %s", (_n, nouvelle) => {
  it("est reconnu par le slug de l'image : droits réservés, usage de presse, jamais CC BY", async () => {
    refonte.nouvelle = nouvelle;
    const html = await rendre(
      "axion-ia-horizontal-logo-white-background",
      "autre",
      "cc-by-4.0",
      "axion-ia-logo-horizontal-fond-blanc",
    );
    expect(html).toContain(MENTION_LOGO_DROITS_RESERVES);
    expect(html).not.toMatch(/CC[ -]BY|creativecommons|librement/i);
    const image = noeudImage(html);
    expect(String(image?.copyrightNotice)).toContain(MENTION_LOGO_DROITS_RESERVES);
    expect(image?.license).toBe(urlLicenceDesImages());
    expect(image?.acquireLicensePage).toBe(urlContactLicenceImages());
  });
});

const PRESSE = "tous droits réservés, usage de presse et de citation autorisé.";

describe.each([
  ["fiche actuelle, nouveau logo", false, "all-rights-reserved-press"],
  ["fiche actuelle, ancien logo noté CC BY en base", false, "cc-by-4.0"],
  ["fiche 2027, nouveau logo", true, "all-rights-reserved-press"],
  ["fiche 2027, ancien logo noté CC BY en base", true, "cc-by-4.0"],
])("logo, usage de presse autorisé : %s", (_n, nouvelle, licence) => {
  it("page, FAQ et JSON-LD disent la même chose, sans licence libre", async () => {
    refonte.nouvelle = nouvelle;
    const html = await rendre(
      "axion-ia-logo-officiel-cercle-orange-fond-blanc-avatar-profil",
      "logo",
      licence,
    );
    const visible = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");
    expect(MENTION_LOGO_DROITS_RESERVES).toBe(`Logo Axion-IA.com : ${PRESSE}`);
    expect(visible).toContain(MENTION_LOGO_DROITS_RESERVES);
    expect(html).not.toMatch(/CC[ -]BY|creativecommons|librement/i);
    const image = noeudImage(html);
    expect(image?.copyrightNotice).toBe(`© 2026 Axion IA SAS — Logo Axion-IA.com : ${PRESSE}`);
    expect((image?.copyrightHolder as Record<string, unknown>).name).toBe("Axion IA SAS");
    expect(image?.creditText).toBe("Axion-IA.com");
    expect(image?.license).toBe(urlLicenceDesImages());
    expect(image?.acquireLicensePage).toBe(urlContactLicenceImages());
    // Ni la FAQ visible ni la FAQ structurée ne mettent un refus devant l'autorisation de presse.
    expect(html).not.toMatch(/pas sans autorisation écrite/);
    // La réponse de la FAQ structurée est la phrase affichée.
    expect(html.split(MENTION_LOGO_DROITS_RESERVES).length).toBeGreaterThan(4);
  });
});

describe.each([
  ["fiche actuelle", false],
  ["fiche 2027", true],
])("photo du fondateur notée CC BY en base, %s", (_n, nouvelle) => {
  it.each(["axion-ia-williams-jullin-reunion-dirigeant", "williams-jullin-portrait-a-son-bureau"])(
    "%s : page, FAQ et JSON-LD réservés, sans autorisation ajoutée",
    async (slug) => {
      refonte.nouvelle = nouvelle;
      const html = await rendre(slug, "audits", "cc-by-4.0");
      const phrase = "© 2026 Axion IA SAS — Tous droits réservés.";
      expect(html).not.toMatch(/CC[ -]BY|creativecommons|librement/i);
      expect(html).not.toMatch(/usage de presse|citation autoris/i);
      // Crédit, mention à recopier, FAQ visible et FAQ structurée.
      expect(html.split(phrase).length).toBeGreaterThan(4);
      const image = noeudImage(html);
      expect(image?.copyrightNotice).toBe(phrase);
      expect(image?.creditText).toBe("Axion-IA.com");
      expect(image?.license).toBe(urlLicenceDesImages());
      expect(image?.acquireLicensePage).toBe(urlContactLicenceImages());
    },
  );
});

describe("fiche d'une image qui n'est pas un logo : licence inchangée", () => {
  it("garde CC BY 4.0, le crédit, la licence et acquireLicensePage", async () => {
    const html = await rendre("audit-ia-pme", "audits");
    const visible = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");
    expect(visible).toContain("CC BY 4.0");
    expect(visible).toContain("Réutilisez cette image librement");
    expect(visible).not.toContain(MENTION_LOGO_DROITS_RESERVES);
    const image = noeudImage(html);
    expect(image?.license).toBeTruthy();
    expect(image?.acquireLicensePage).toBe("https://axion-ia.com/fr/galerie/audit-ia-pme");
    expect(image?.creditText).toBe("Axion-IA.com");
    expect(image?.copyrightNotice).toBe("© 2026 Axion IA SAS — Licence CC BY 4.0");
  });
});

describe("nom de la licence à l'écran", () => {
  it("écrit « CC BY 4.0 », jamais le code « cc-by-4.0 » rangé en base", async () => {
    SLUG = "audit-ia-pme";
    PARAMS = Promise.resolve({ locale: "fr" as const, slug: SLUG });
    const base = traduction();
    bd.findFirst.mockResolvedValue({
      ...base,
      image: { ...base.image, licenseType: "cc-by-4.0" },
    });
    const html = renderToStaticMarkup(
      (await ImageDetailPublicPage({ params: PARAMS })) as ReactNode,
    );
    expect(html).toContain("CC BY 4.0");
    expect(html).not.toContain("cc-by-4.0");
  });
});
