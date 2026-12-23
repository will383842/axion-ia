/**
 * IMG-04 (code) — robots.txt et plan des images, avec les photos du fondateur visibles de Google
 * (#4390, qui annule #4328) et les en-têtes `/image-bank/…` (#4259).
 *
 * Conclusion écrite sur `/api/og` : il SERT les images de partage (OG) de blog, actualités,
 * presse, implantations, connaissances, accueil… ; le fermer casserait tous les aperçus
 * sociaux. Il reste donc `Allow` (déjà verrouillé par `src/app/robots.spec.ts`), et on le
 * re-verrouille ici. Aucune adresse `/api/og` n'est dans les plans d'images.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany } } }));

import robots from "../../../app/robots";

const LONG = "x".repeat(120);

function ligne(slug: string, filePath: string) {
  return {
    filePath,
    fileHash: "abcdef0123456789",
    module: null,
    targetCity: null,
    geoPlacename: null,
    updatedAt: new Date("2026-12-01"),
    publishedAt: new Date("2026-12-01"),
    createdAt: new Date("2026-12-01"),
    translations: [
      {
        languageCode: "fr",
        slug,
        title: slug,
        alt: slug,
        description: LONG,
        aiSummary: null,
      },
    ],
  };
}

function groupeEtoile() {
  const regles = robots().rules;
  const liste = Array.isArray(regles) ? regles : [regles];
  const r = liste.find((x) => x.userAgent === "*");
  const versListe = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
  return { allow: versListe(r?.allow), disallow: versListe(r?.disallow) };
}

function ferme(motif: string, chemin: string): boolean {
  if (motif === "") return false;
  const re = new RegExp("^" + motif.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*"));
  return re.test(chemin);
}

describe("IMG-04 — robots.txt", () => {
  it("ne ferme aucun fichier d'image, photos du fondateur comprises", () => {
    const { disallow } = groupeEtoile();
    for (const chemin of [
      "/image-bank/3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b/williams-jullin-portrait.webp",
      "/images/axion-ia-williams-jullin-portrait.webp",
    ]) {
      expect(
        disallow.filter((m) => ferme(m, chemin)),
        chemin,
      ).toEqual([]);
    }
  });

  it("l'optimiseur d'images reste ouvert par un Allow plus long que Disallow /_next/", () => {
    expect(groupeEtoile().allow).toContain("/_next/image");
  });

  it("garde /api/og ouvert : il sert les images de partage", () => {
    const { allow, disallow } = groupeEtoile();
    expect(allow).toContain("/api/og");
    // `Disallow: /api/` le couvrirait sans l'Allow, plus long : le témoin prouve que l'Allow est nécessaire.
    expect(disallow).toContain("/api/");
  });
});

describe("IMG-04 — plan des images de la galerie", () => {
  beforeEach(() => {
    findMany.mockReset();
    delete process.env["DATABASE_URL"];
  });

  it("annonce les photos du fondateur, sans lien de téléchargement, ni /api/og, ni /_next/image", async () => {
    findMany.mockResolvedValue([
      ligne("ia-btp-chiffrage", "/image-bank/aaaa/ia-btp-chiffrage.webp"),
      ligne("williams-jullin-portrait", "/image-bank/bbbb/williams-jullin-portrait.webp"),
      ligne("axion-ia-williams-jullin-bureau", "/images/axion-ia-williams-jullin-bureau.webp"),
    ]);
    const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
    const xml = await (await GET()).text();
    expect(xml).toContain("/galerie/ia-btp-chiffrage");
    expect(xml).toContain("/galerie/williams-jullin-portrait");
    expect(xml).toContain("/galerie/axion-ia-williams-jullin-bureau");
    expect(xml).not.toMatch(/telecharger|\/download/);
    expect(xml).not.toContain("/api/og");
    expect(xml).not.toContain("/_next/image");
    const locs = [...xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => m[1] ?? "");
    expect(locs.length).toBeGreaterThan(0);
    for (const loc of locs) expect(loc).toMatch(/^https?:\/\/[^/]+\/(image-bank|images)\//);
  });
});
