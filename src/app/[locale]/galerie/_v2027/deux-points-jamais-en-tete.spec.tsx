/**
 * « : » (et « ; ? ! ») ne commence jamais une ligne : H1, vignette voisine, fil d'Ariane et grille portent l'espace
 * insécable ; le BreadcrumbList garde le nom d'origine. Le rendu passe par la VRAIE page, base simulée.
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst },
    imageAsset: { findMany: bd.findMany },
  },
}));

import ImageDetailPublicPage from "../[slug]/page";
import { GrilleImages2027, type ImageGalerie } from "./commun";
import { decouperInsecables } from "@/lib/galerie/typographie";

const TITRE = "Audit : la méthode";
const TITRE_MARQUE = "Audit par Axion-IA.com : la méthode";

function image(id: string, slug: string, title: string) {
  return {
    id,
    slug,
    filePath: "images/a.webp",
    avifPath: null,
    thumbnailPath: null,
    fileHash: "abcdef1234567890",
    width: 1200,
    height: 630,
    fileFormat: "webp",
    fileSize: 1,
    module: "audits",
    copyrightHolder: "Axion-IA",
    licenseType: "cc-by-4.0",
    licenseUrl: null,
    keywordsPrimary: null,
    keywordsSecondary: [],
    tags: [],
    publishedAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-01T10:00:00Z"),
    createdAt: new Date("2026-12-01T10:00:00Z"),
    // Texte assez long : sinon la page serait `noindex`, donc jamais proposée en voisine.
    translations: [{ slug, title, alt: "Alt", description: "x".repeat(120) }],
  };
}

function fiche(title: string) {
  return {
    slug: "audit",
    languageCode: "fr",
    isPublished: true,
    title,
    alt: "Alt",
    caption: null,
    description: "Une réunion autour d'une table.",
    aiSummary: null,
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    faq: null,
    liens: null,
    image: image("i1", "audit", title),
  };
}

/** Texte lu : balises de la marque retirées, l'espace insécable notée « ~ » pour la voir. */
const lu = (html: string) =>
  html
    .replace(/<span class="nw">([^<]*)<\/span>/g, "$1")
    .replace(/<\/?em[^>]*>/g, "")
    .replace(/\u00a0|&nbsp;/g, "~");

async function rendre(title: string) {
  bd.findFirst.mockResolvedValue(fiche(title));
  bd.findMany.mockResolvedValue([image("i2", "voisine", title)]);
  const page = await ImageDetailPublicPage({
    params: Promise.resolve({ locale: "fr" as const, slug: "audit" }),
  });
  const html = renderToStaticMarkup(page as ReactNode);
  const json = [
    ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
  ].flatMap((m) => {
    const j = JSON.parse(m[1]!) as Record<string, unknown>;
    return (j["@graph"] as Record<string, unknown>[] | undefined) ?? [j];
  });
  const fil = json.find((n) => n["@type"] === "BreadcrumbList") as {
    itemListElement: Array<{ name: string }>;
  };
  return { html, nomDuFil: fil.itemListElement.at(-1)?.name };
}

const bloc = (html: string, motif: RegExp) => lu(motif.exec(html)?.[0] ?? "");

beforeEach(() => {
  bd.findFirst.mockReset();
  bd.findMany.mockReset();
});

describe.each([
  ["titre simple", TITRE, "Audit~: la méthode"],
  ["marque suivie de « : »", TITRE_MARQUE, "Audit par Axion-IA.com~: la méthode"],
])("%s", (_n, titre, attendu) => {
  it("H1", async () => {
    const { html } = await rendre(titre);
    expect(bloc(html, /<h1[\s\S]*?<\/h1>/)).toContain(attendu);
  });
  it("vignette voisine", async () => {
    const { html } = await rendre(titre);
    expect(bloc(html, /<span class="gf-voisine-t">[\s\S]*?<\/a>/)).toContain(attendu);
    // La marque et son signe dans le MÊME morceau : en `inline-block`, une coupure tomberait sinon entre les deux.
    if (titre === TITRE_MARQUE)
      expect(html).toMatch(
        /<span class="gf-voisine-t">[^<]*<span class="nw">Axion-IA\.com(?:\u00a0|&nbsp;):<\/span>/,
      );
  });
  it("fil d'Ariane à l'écran, nom d'origine dans le BreadcrumbList", async () => {
    const { html, nomDuFil } = await rendre(titre);
    expect(bloc(html, /<nav[^>]*aria-label="Fil d(?:'|&#x27;)Ariane"[\s\S]*?<\/nav>/)).toContain(
      attendu,
    );
    expect(nomDuFil).toBe(titre);
  });
  it("grille du hub", () => {
    const html = renderToStaticMarkup(
      <GrilleImages2027 images={[image("i1", "audit", titre) as unknown as ImageGalerie]} />,
    );
    expect(bloc(html, /<figcaption>[\s\S]*?<\/figcaption>/)).toContain(attendu);
    // Le lien est en `inline-flex` : un seul enfant, sinon la marque fait sa propre colonne et le titre se disloque.
    expect(html).toMatch(
      /<figcaption><p><a [^>]*><span>(?:[^<]|<span class="nw">[^<]*<\/span>)*<\/span><\/a>/,
    );
  });
});

describe("la marque et le signe qui la suit forment un seul morceau", () => {
  it.each([":", ";", "?", "!", "»"])("« %s »", (signe) => {
    for (const mot of ["Axion-IA.com", "start-up", "rendez-vous"]) {
      expect(decouperInsecables(`Avec ${mot} ${signe} suite`)).toContainEqual({
        texte: `${mot}\u00a0${signe}`,
        insecable: true,
      });
    }
  });
});
