// @vitest-environment node
/** G9-10c : images phares de la galerie dans `llms.txt`. */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { imageAssetTranslation: { findMany: h.findMany } } }));

import { IMAGES_PHARES, imagesPharesPourLlms, sectionImagesPharesLlms } from "./images-phares";
import { imageEstMasquee } from "@/content/galerie/images-masquees";
import { forbiddenClaimsFor } from "@/server/image-bank/utils/forbidden-claims";
import { FORBIDDEN_PRODUCTION_MENTION } from "@/server/image-bank/utils/production-mention";

const SITE = "https://axion-ia.com";
const LONG = "x".repeat(120);
const URL_INITIALE = process.env.DATABASE_URL;
const image = { module: null, targetCity: null, geoPlacename: null };

afterEach(() => {
  h.findMany.mockReset();
  if (URL_INITIALE === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = URL_INITIALE;
});

describe("liste des images phares", () => {
  it("au plus 3 images par thème, aucun doublon", () => {
    const parTheme = new Map<string, number>();
    for (const i of IMAGES_PHARES) parTheme.set(i.theme, (parTheme.get(i.theme) ?? 0) + 1);
    expect(Math.max(...parTheme.values())).toBeLessThanOrEqual(3);
    const slugs = IMAGES_PHARES.map((i) => i.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("ni promesse, ni prix, ni pourcentage, ni ville du siège, ni mention de production", () => {
    for (const i of IMAGES_PHARES) {
      const texte = `${i.theme} ${i.titre}`;
      expect(texte, i.slug).not.toMatch(forbiddenClaimsFor("title"));
      expect(texte, i.slug).not.toMatch(FORBIDDEN_PRODUCTION_MENTION);
      expect(`${texte} ${i.slug}`, i.slug).not.toMatch(
        /%|€|pourcent|gagnant|garanti|zero-risque|12-personnes|hero-ville|grenoble/i,
      );
      expect(i.titre.length, i.titre).toBeLessThanOrEqual(60);
    }
  });
});

describe("images phares et images masquées (G9-10e)", () => {
  it("aucune image phare n'est dans la liste des images masquées", () => {
    for (const i of IMAGES_PHARES) expect(imageEstMasquee(i.slug), i.slug).toBe(false);
  });
});

describe("fiches publiées et indexables seulement", () => {
  it("demande à la base les seules fiches publiées, et écarte les fiches non indexables", async () => {
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/x";
    const [a, b] = IMAGES_PHARES;
    h.findMany.mockResolvedValue([
      { slug: a?.slug, description: LONG, aiSummary: null, image },
      { slug: b?.slug, description: "trop court", aiSummary: null, image },
    ]);
    expect((await imagesPharesPourLlms()).map((i) => i.slug)).toEqual([a?.slug]);
    expect(h.findMany.mock.calls[0]?.[0]?.where).toMatchObject({
      languageCode: "fr",
      isPublished: true,
      image: { isActive: true, deletedAt: null, publishedAt: { not: null } },
    });
  });

  it("build stub : aucune requête, liste vide", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await imagesPharesPourLlms()).toEqual([]);
    expect(h.findMany).not.toHaveBeenCalled();
  });

  it("base muette : liste vide, jamais d'erreur", async () => {
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/x";
    h.findMany.mockRejectedValue(new Error("P2021"));
    expect(await imagesPharesPourLlms()).toEqual([]);
  });
});

describe("section", () => {
  it("un lien par fiche, au format de la norme", () => {
    const section = sectionImagesPharesLlms(IMAGES_PHARES, SITE);
    expect(section.startsWith("## Images phares de la galerie\n\n")).toBe(true);
    const lignes = section.split("\n").filter((l) => l.startsWith("- "));
    expect(lignes).toHaveLength(IMAGES_PHARES.length);
    for (const l of lignes) {
      expect(l).toMatch(
        /^- \[[^\]]+\]\(https:\/\/axion-ia\.com\/fr\/galerie\/[a-z0-9-]+\): Thème : [^.]+\.$/,
      );
    }
  });

  it("aucune fiche : aucune section", () => {
    expect(sectionImagesPharesLlms([], SITE)).toBe("");
  });
});
