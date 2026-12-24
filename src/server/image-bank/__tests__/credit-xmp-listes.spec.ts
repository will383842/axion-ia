// @vitest-environment node
//
// IMAGES-150 : chaque webp de la banque (racine de `public/images/`) est soit au manifeste
// (CC BY 4.0 écrite dans le fichier), soit dans les exclus (avec un motif), jamais les deux.
// Un logo, une photo de Williams Jullin ou une photo de tiers n'est jamais au manifeste.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { imageEstUnLogo } from "@/content/galerie/classement";
import { imageEstFaiteParIa } from "@/content/galerie/images-ia";
import { imageEstMasquee, IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { estNomDePhotoDuFondateur, estPhotoDuFondateur } from "@/content/galerie/photos-fondateur";
import { cibleSlugGalerie } from "@/lib/galerie/redirections-g9-3";
import { estImageUnsplash } from "@/lib/images/photos-unsplash-locales";
import { xmpBanque } from "../xmp-banque";
import { ajouterXmpWebp, lireXmpWebp } from "../xmp-webp";

const RACINE = process.cwd();
const IMAGES = join(RACINE, "public", "images");
const LOTS = join(RACINE, "docs", "image-bank");
const CC_BY = "creativecommons.org/licenses/by/4.0";

const lire = (...chemin: string[]) => readFileSync(join(RACINE, ...chemin), "utf8");

type Liste = Record<string, string>;
const MANIFESTE = JSON.parse(
  lire("docs", "image-bank", "credit-xmp-public-images.manifeste.json"),
) as Liste;
const EXCLUS = JSON.parse(
  lire("docs", "image-bank", "credit-xmp-public-images.exclus.json"),
) as Liste;
const FICHIERS = readdirSync(IMAGES).filter((f) => f.endsWith(".webp"));

/** Module et titulaire déclarés par le dépôt : lots, liste source et graines. */
const MODULES = new Map<string, string>();
const TITULAIRES = new Map<string, string>();
for (const source of ["prisma/seeds/image-bank/seed-images.ts", "scripts/seed-images.cjs"]) {
  for (const [, slug, module] of lire(source).matchAll(/slug: "([^"]+)",\s*module: "([^"]+)"/g)) {
    MODULES.set(slug as string, module as string);
  }
}
for (const lot of readdirSync(LOTS)) {
  for (const nom of ["fiches.json", "source.json"]) {
    if (!existsSync(join(LOTS, lot, nom))) continue;
    const fiches = JSON.parse(readFileSync(join(LOTS, lot, nom), "utf8")) as Array<{
      slug: string;
      module?: string;
      copyright?: string;
    }>;
    for (const f of fiches) {
      if (f.module) MODULES.set(f.slug, f.module);
      if (f.copyright) TITULAIRES.set(f.slug, f.copyright);
    }
  }
}

const slugDe = (fichier: string) => fichier.replace(/\.webp$/, "").replace(/-thumb$/, "");
const slugsDe = (fichier: string) => {
  const slug = slugDe(fichier);
  return [slug, cibleSlugGalerie(slug) ?? slug];
};

const estLogo = (fichier: string) =>
  /^logo(-icon)?$/.test(slugDe(fichier)) ||
  slugsDe(fichier).some((slug) => imageEstUnLogo({ slug }) || MODULES.get(slug) === "logo");
const estFondateur = (fichier: string) =>
  slugsDe(fichier).some((slug) => estPhotoDuFondateur({ slug }) || estNomDePhotoDuFondateur(slug));
const estTiers = (fichier: string) =>
  estImageUnsplash(`/images/${fichier}`) ||
  slugsDe(fichier).some((slug) => (TITULAIRES.get(slug) ?? "Axion IA SAS") !== "Axion IA SAS");

const estIa = (fichier: string) => imageEstFaiteParIa(slugDe(fichier));

/** Défauts du crédit et des droits écrits DANS un fichier (XMP, et EXIF lu en texte). */
function defautsDuFichier(fichier: string, octets: Buffer): string[] {
  const vus: string[] = [];
  if (/<photoshop:Credit>Axion IA SAS</.test(lireXmpWebp(octets) ?? "")) {
    vus.push(`crédit « Axion IA SAS » au lieu de « Axion-IA.com » : ${fichier}`);
  }
  const exif = octets.includes("Exif\0\0") || octets.includes("EXIF");
  if (
    estIa(fichier) &&
    (/creativecommons|©|CopyrightOwner/.test(lireXmpWebp(octets) ?? "") ||
      (exif && /\(C\) 20\d\d|© 20\d\d/.test(octets.toString("utf8"))))
  ) {
    vus.push(`licence ou « © » dans une image faite par IA : ${fichier}`);
  }
  return vus;
}

/** Tous les défauts des deux listes. `[]` quand tout est juste. */
function defauts(
  fichiers: readonly string[],
  manifeste: Liste,
  exclus: Liste,
  tiers: (f: string) => boolean = estTiers,
): string[] {
  const vus: string[] = [];
  for (const f of fichiers) {
    const auManifeste = f in manifeste;
    const dansExclus = f in exclus;
    if (!auManifeste && !dansExclus) vus.push(`ni manifeste ni exclus : ${f}`);
    if (auManifeste && dansExclus) vus.push(`dans les deux listes : ${f}`);
    const vignette = f.replace(/\.webp$/, "-thumb.webp");
    if (fichiers.includes(vignette) && auManifeste !== vignette in manifeste) {
      vus.push(`grande image et vignette au sort différent : ${f}`);
    }
  }
  for (const [f, motif] of Object.entries(exclus)) {
    if (!motif.trim()) vus.push(`motif vide : ${f}`);
    if (motif.startsWith("masquée") && !slugsDe(f).some(imageEstMasquee)) {
      vus.push(`motif « masquée » pour une image qui ne l'est plus : ${f}`);
    }
  }
  for (const f of Object.keys(manifeste)) {
    if (estLogo(f)) vus.push(`logo au manifeste : ${f}`);
    if (estFondateur(f)) vus.push(`photo de Williams Jullin au manifeste : ${f}`);
    if (tiers(f)) vus.push(`photo de tiers au manifeste : ${f}`);
    if (estIa(f)) vus.push(`image faite par IA au manifeste : ${f}`);
  }
  return vus;
}

describe("listes du crédit XMP de la banque d'images", () => {
  it("les deux listes du dépôt sont justes", () => {
    expect(FICHIERS.length).toBeGreaterThan(700);
    expect(defauts(FICHIERS, MANIFESTE, EXCLUS)).toEqual([]);
    const absents = [...Object.keys(MANIFESTE), ...Object.keys(EXCLUS)].filter(
      (f) => !FICHIERS.includes(f),
    );
    expect(absents).toEqual([]);
  });

  it("chaque fichier du manifeste porte la CC BY ; aucun logo ni photo de Williams Jullin ne la porte", () => {
    const xmp = (f: string) => lireXmpWebp(readFileSync(join(IMAGES, f))) ?? "";
    expect(Object.keys(MANIFESTE).filter((f) => !xmp(f).includes(CC_BY))).toEqual([]);
    const reserves = FICHIERS.filter((f) => estLogo(f) || estFondateur(f));
    expect(reserves.length).toBeGreaterThan(30);
    expect(reserves.filter((f) => xmp(f).includes(CC_BY))).toEqual([]);
  }, 60_000);

  it("aucun fichier ne crédite « Axion IA SAS » ; aucune image IA ne porte de licence ni de ©", () => {
    expect(FICHIERS.filter(estIa).length).toBeGreaterThan(30);
    expect(FICHIERS.flatMap((f) => defautsDuFichier(f, readFileSync(join(IMAGES, f))))).toEqual([]);
  }, 60_000);

  describe("le contrôle rougit", () => {
    it("crédit à la raison sociale, ou CC BY dans une image IA", () => {
      const ia = "axion-ia-home-bandeau-team.webp";
      const base = readFileSync(join(IMAGES, ia));
      const fautif = ajouterXmpWebp(
        base,
        xmpBanque({
          creditText: "Axion IA SAS",
          copyrightNotice: "© 2026 Axion IA SAS — Licence CC BY 4.0",
          licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
          ficheUrl: "https://axion-ia.com/fr/galerie/x",
        }),
      );
      const vus = defautsDuFichier(ia, fautif).join("\n");
      expect(vus).toContain("au lieu de « Axion-IA.com »");
      expect(vus).toContain("faite par IA : " + ia);
      expect(defauts([], { [ia]: "x" }, {}).join("\n")).toContain("faite par IA au manifeste");
    });

    const juste = Object.keys(MANIFESTE)[0] as string;
    const logo = "axion-ia-logo-horizontal-fond-blanc.webp";
    const fondateur = "williams-jullin-portrait-a-son-bureau-thumb.webp";
    const masquee = `${IMAGES_MASQUEES[0]?.slug}.webp`;

    it.each([
      ["fichier oublié", ["oubli.webp"], {}, {}, "ni manifeste ni exclus"],
      ["fichier dans les deux", [juste], { [juste]: "x" }, { [juste]: "y" }, "dans les deux"],
      ["vignette à part", ["a.webp", "a-thumb.webp"], { "a.webp": "a" }, {}, "sort différent"],
      ["masquée qui ne l'est plus", [], {}, { [juste]: "masquée (image-coupee)" }, "ne l'est plus"],
      ["logo au manifeste", [], { [logo]: "x" }, {}, "logo au manifeste"],
      ["fondateur au manifeste", [], { [fondateur]: "x" }, {}, "Williams Jullin au manifeste"],
    ])("%s", (_nom, fichiers, manifeste, exclus, attendu) => {
      expect(defauts(fichiers, manifeste, exclus).join("\n")).toContain(attendu);
    });

    it("photo de tiers au manifeste (URL Unsplash ou titulaire tiers)", () => {
      const slug = "photo-d-un-tiers";
      TITULAIRES.set(slug, "Une autre personne");
      expect(defauts([], { [`${slug}.webp`]: slug }, {}).join("\n")).toContain("tiers");
      TITULAIRES.delete(slug);
      expect(defauts([], { [juste]: "x" }, {}, () => true).join("\n")).toContain("tiers");
    });

    it("une image encore masquée garde son motif", () => {
      expect(defauts([], {}, { [masquee]: "masquée (promesse-garantie)" })).toEqual([]);
    });
  });
});
