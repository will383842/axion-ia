// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REGIONS } from "@/content/regions";
import { getVilleCore } from "@/content/villes/core";
import { slugVilleImage } from "@/server/image-bank/indexabilite";
import {
  REGIONS_AVEC_VILLES,
  estRegionConnue,
  libelleVille,
  regionDeImage,
  villesParRegion,
  type ImageDeVille,
} from "../villes-par-region";

const SEED = readFileSync(join(process.cwd(), "prisma/seeds/image-bank/seed-images.ts"), "utf8");
const IMAGES_GRAINE: ImageDeVille[] = [
  ...SEED.matchAll(
    /slug: "([^"]+)",\s*module: "ville",\s*targetCity: "([^"]*)"(?:,\s*geoPosition: "[^"]*",\s*geoPlacename: "([^"]*)")?/g,
  ),
].map((m) => ({
  slug: m[1] as string,
  module: "ville",
  targetCity: m[2] as string,
  geoPlacename: m[3] ?? null,
}));

describe("villes rangées par région", () => {
  it("la graine porte 64 images de villes", () => {
    expect(IMAGES_GRAINE).toHaveLength(64);
  });

  it("chaque ville de la graine a une région, Grenoble comprise", () => {
    for (const image of IMAGES_GRAINE) {
      const ville = slugVilleImage(image);
      expect(getVilleCore(ville ?? ""), `${image.slug} (${ville})`).toBeTruthy();
      expect(regionDeImage(image), image.slug).toBeTruthy();
    }
  });

  it("Grenoble est rangée en Auvergne-Rhône-Alpes, sans être l'image de la région", () => {
    const region = villesParRegion(IMAGES_GRAINE).find((r) => r.region === "auvergne-rhone-alpes");
    expect(region?.villes.find((v) => v.slugVille === "grenoble")).toMatchObject({
      nom: "Grenoble",
      nbImages: 1,
      indexable: true,
    });
    expect(region?.vignette).not.toMatch(/grenobl/i);
  });

  it("la liste fermée des régions est exactement celle des villes de la graine", () => {
    const regions = new Set(villesParRegion(IMAGES_GRAINE).map((r) => r.region));
    expect([...regions].sort()).toEqual([...REGIONS_AVEC_VILLES].sort());
    for (const r of REGIONS_AVEC_VILLES) expect(estRegionConnue(r)).toBe(true);
    expect(estRegionConnue("corse")).toBe(false);
    expect(estRegionConnue("grenoble")).toBe(false);
  });

  it("les régions sont dans l'ordre du site", () => {
    const ordreSite = REGIONS.map((r) => r.slug);
    const sortie = villesParRegion(IMAGES_GRAINE).map((r) => r.region);
    expect(sortie).toEqual(ordreSite.filter((s) => sortie.includes(s)));
  });

  it("pas de doublon : Paris ×5 donne une seule ligne « Paris (5 images) »", () => {
    const idf = villesParRegion(IMAGES_GRAINE).find((r) => r.region === "ile-de-france");
    const paris = idf?.villes.filter((v) => v.slugVille === "paris") ?? [];
    expect(paris).toHaveLength(1);
    expect(paris[0]?.nbImages).toBe(5);
    expect(libelleVille(paris[0] as never)).toBe("Paris (5 images)");
    expect(libelleVille({ nom: "Lyon", nbImages: 1 })).toBe("Lyon");
  });

  it("une ville dont la fiche est en noindex reste en lien simple, sans vignette", () => {
    const sortie = villesParRegion(IMAGES_GRAINE);
    for (const r of sortie) {
      const vignette = r.vignette;
      if (vignette) {
        expect(r.villes.find((v) => v.ficheSlug === vignette)?.indexable).toBe(true);
      }
    }
    // Les fiches en attente (Créteil, Roubaix, Rueil-Malmaison…, cf. `en-attente.ts`) restent en noindex :
    // leur ligne est un lien simple. Les villes de la graine hors de cette liste sont indexées.
    const EN_ATTENTE = new Set([
      "creteil",
      "nanterre",
      "roubaix",
      "versailles",
      "vitry-sur-seine",
      "rueil-malmaison",
      "saint-marcellin",
    ]);
    for (const r of sortie)
      for (const v of r.villes) expect(v.indexable, v.slugVille).toBe(!EN_ATTENTE.has(v.slugVille));
    const ajaccio = villesParRegion([
      { slug: "x-ajaccio", module: "ville", targetCity: "Ajaccio", geoPlacename: null },
    ]).flatMap((r) => r.villes);
    expect(ajaccio.find((v) => v.slugVille === "ajaccio")?.indexable).toBe(false);
  });

  it("ignore les images qui ne sont pas des villes", () => {
    expect(
      villesParRegion([{ slug: "x", module: "logo", targetCity: "Lyon", geoPlacename: null }]),
    ).toEqual([]);
  });
});
