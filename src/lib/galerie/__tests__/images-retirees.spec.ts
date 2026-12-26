// Garde : l'image retirée par le fondateur ne doit jamais réapparaître.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DESTINATION_IMAGE_RETIREE,
  SANS_IMAGES_RETIREES,
  SLUGS_IMAGES_RETIREES,
  TRADUCTION_SANS_RETIREES,
  estImageRetiree,
} from "../images-retirees";
import { cheminRedirectionGalerie } from "../redirections-g9-3";

const SLUG = "axion-ia-williams-jullin-portrait-salle-de-reunion";
const RACINE = join(__dirname, "..", "..", "..", "..");
const lire = (f: string) => readFileSync(join(RACINE, f), "utf8");

describe("images retirées de la galerie", () => {
  it("la liste porte le portrait de salle de réunion", () => {
    expect(SLUGS_IMAGES_RETIREES).toContain(SLUG);
    expect(estImageRetiree(SLUG)).toBe(true);
    expect(estImageRetiree("axion-ia-williams-jullin-reunion-dirigeant")).toBe(false);
  });

  it.each([
    `/fr/galerie/${SLUG}`,
    `/fr/galerie/${SLUG}/`,
    `/fr/galerie/${SLUG}/telecharger`,
    `/en/gallery/${SLUG}`,
    `/en/gallery/${SLUG}/telecharger`,
    `/galerie/${SLUG}`,
  ])("%s répond par une redirection vers le hub", (chemin) => {
    expect(cheminRedirectionGalerie(chemin)).toBe(DESTINATION_IMAGE_RETIREE);
    expect(DESTINATION_IMAGE_RETIREE).toBe("/fr/galerie");
  });

  it("la photo de réunion de travail est retirée elle aussi, page et téléchargement", () => {
    const slug = "williams-jullin-reunion-de-travail-en-salle-de-reunion";
    expect(estImageRetiree(slug)).toBe(true);
    for (const chemin of [
      `/fr/galerie/${slug}`,
      `/fr/galerie/${slug}/telecharger`,
      `/en/gallery/${slug}`,
    ]) {
      expect(cheminRedirectionGalerie(chemin)).toBe(DESTINATION_IMAGE_RETIREE);
    }
    expect(JSON.stringify(SANS_IMAGES_RETIREES)).toContain(slug);
    expect(JSON.stringify(TRADUCTION_SANS_RETIREES)).toContain(slug);
    expect(existsSync(join(RACINE, "public", "images", `${slug}-thumb.webp`))).toBe(false);
  });

  it("les autres images ne sont pas redirigées", () => {
    expect(
      cheminRedirectionGalerie("/fr/galerie/axion-ia-williams-jullin-reunion-dirigeant"),
    ).toBeNull();
  });

  it("les fragments de filtre excluent le slug retiré", () => {
    expect(JSON.stringify(SANS_IMAGES_RETIREES)).toContain(SLUG);
    expect(JSON.stringify(TRADUCTION_SANS_RETIREES)).toContain(SLUG);
  });

  it.each([
    "src/app/[locale]/galerie/page.tsx",
    "src/app/[locale]/galerie/[slug]/page.tsx",
    "src/app/[locale]/galerie/[slug]/telecharger/route.ts",
    "src/app/sitemaps/images-fr.xml/route.ts",
    "src/app/sitemaps/images-en.xml/route.ts",
    "src/app/_llms/images-phares.ts",
    "src/server/image-bank/services/image-bank.service.ts",
    "src/server/image-bank/liens-croises.ts",
    "src/server/press/queries.ts",
    "src/server/site-explorer/route-enumerator.ts",
    "src/server/content-gen/images/assign-hero-image.ts",
  ])("%s applique la liste des images retirées", (f) => {
    expect(lire(f)).toMatch(/SANS_IMAGES_RETIREES|TRADUCTION_SANS_RETIREES|SLUGS_IMAGES_RETIREES/);
  });

  it("le lot à semer ne contient plus l'image et ses fichiers sont retirés de public/", () => {
    const fiches = JSON.parse(lire("docs/image-bank/williams/fiches.json")) as { slug: string }[];
    expect(fiches).toHaveLength(7);
    expect(fiches.map((f) => f.slug)).not.toContain(SLUG);
    for (const s of [".avif", ".webp", "-thumb.webp"]) {
      expect(existsSync(join(RACINE, "public", "images", `${SLUG}${s}`))).toBe(false);
    }
  });
});
