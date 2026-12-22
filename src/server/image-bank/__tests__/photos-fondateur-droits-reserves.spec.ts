// @vitest-environment node
/**
 * Décision du propriétaire (22/12/2026) : toute photo où apparaît Williams Jullin est « tous droits
 * réservés, usage de presse et de citation autorisé », comme les logos ; les autres restent en CC BY.
 * La liste est explicite : ce test rougit si une donnée du dépôt au nom du fondateur y manque.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { THEME_DES_IMAGES, VITRINES } from "@/content/galerie/classement";
import { FICHIERS_PHOTOS_FONDATEUR } from "@/content/galerie/fichiers-photos-fondateur";
import { estPhotoDuFondateur, SLUGS_PHOTOS_FONDATEUR } from "@/content/galerie/photos-fondateur";
import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";
import { PRESS_KIT_ASSETS } from "@/content/press";
import {
  MENTION_PHOTOS_PRESSE,
  MENTION_PHOTOS_PRESSE_EN,
  PHOTOS_PRESSE_FONDATEUR,
} from "@/content/presse-photos-fondateur";
import { SLUGS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";
import {
  estSousLicenceLibre,
  LICENCE_DROITS_RESERVES_PRESSE,
  licenceAffichee,
} from "../droits-reserves";
import { proprietesLicence } from "../services/image-seo.service";
import { ensureAsciiSlug } from "../utils/slug";
import { lireXmpAvif } from "../xmp-avif";
import { lireXmpJpeg } from "../xmp-jpeg";
import { lireXmpWebp } from "../xmp-webp";

const RACINE = process.cwd();
const lire = (rel: string) => readFileSync(join(RACINE, rel));
const json = <T>(rel: string) => JSON.parse(lire(rel).toString("utf8")) as T;
const AU_NOM_DU_FONDATEUR = /williams-jullin/;
const PHRASE = "Tous droits réservés, usage de presse et de citation autorisé";

type Fiche = {
  slug: string;
  module: string;
  credit?: string;
  fiche: { title: string; alt: string; caption?: string };
};
const fiches = readdirSync(join(RACINE, "docs/image-bank"), { recursive: true })
  .map(String)
  .filter((f) => /fiches(-validees)?\.json$/.test(f))
  .flatMap((f) => json<Fiche[]>(`docs/image-bank/${f}`));
/** Nommé dans le slug, le crédit, le titre, l'alt ou la légende : il est SUR l'image. (32 descriptions
 *  d'illustrations citent aussi son nom, sans qu'il y apparaisse : elles restent en CC BY.) */
const fichesDuFondateur = fiches.filter((f) =>
  /williams|jullin|fondateur/i.test(
    [f.slug, f.credit, f.fiche.title, f.fiche.alt, f.fiche.caption].join(" "),
  ),
);

describe("liste explicite : rien ne manque", () => {
  it.each([
    ["fiches des lots", fichesDuFondateur.map((f) => f.slug), 7],
    ["textes écrits dans le code", Object.keys(TEXTES_PHOTOS_FONDATEUR), 14],
    [
      "manifeste des portraits",
      json<{ photos: Array<{ titre: string }> }>(
        "prisma/seeds/image-bank/manifeste-photos-fondateur.json",
      ).photos.map((p) => ensureAsciiSlug(p.titre)),
      7,
    ],
    ["images retirées", SLUGS_IMAGES_RETIREES.filter((s) => AU_NOM_DU_FONDATEUR.test(s)), 1],
    [
      "classement de la galerie",
      [...Object.keys(THEME_DES_IMAGES), ...Object.values(VITRINES).flat()].filter((s) =>
        AU_NOM_DU_FONDATEUR.test(s),
      ),
      7,
    ],
    [
      "fichiers de public/images",
      readdirSync(join(RACINE, "public/images"))
        .filter((f) => AU_NOM_DU_FONDATEUR.test(f))
        .map((f) => f.replace(/(-thumb)?\.\w+$/, "")),
      15,
    ],
  ])("%s", (_n, slugs, minimum) => {
    expect(new Set(slugs).size).toBeGreaterThanOrEqual(minimum);
    expect(slugs.filter((slug) => !estPhotoDuFondateur({ slug }))).toEqual([]);
  });

  it("16 photos, sans doublon, toutes à son nom", () => {
    expect(new Set(SLUGS_PHOTOS_FONDATEUR).size).toBe(16);
    for (const s of SLUGS_PHOTOS_FONDATEUR) expect(s).toMatch(AU_NOM_DU_FONDATEUR);
  });
});

const ligne = (slug: string, licenseType: string | null) => ({
  id: "i",
  slug,
  slugCanonique: slug,
  module: "audits",
  licenseType,
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  copyrightHolder: "Axion IA SAS",
  publishedAt: new Date("2026-12-05T10:00:00Z"),
  updatedAt: null,
  createdAt: new Date("2026-12-05T10:00:00Z"),
});
const jsonLd = (image: ReturnType<typeof ligne>) =>
  proprietesLicence({ image, locale: "fr", pageUrl: "https://x/fr", organizationId: "o" });

describe("licence affichée", () => {
  it.each(SLUGS_PHOTOS_FONDATEUR)("%s : réservée, quoi que dise la base", (slug) => {
    for (const licenseType of ["cc-by-4.0", "all-rights-reserved", null]) {
      const image = ligne(slug, licenseType);
      expect(licenceAffichee(image)).toBe(LICENCE_DROITS_RESERVES_PRESSE);
      expect(estSousLicenceLibre(image)).toBe(false);
      const p = jsonLd(image);
      expect(p["copyrightNotice"]).toBe(`© 2026 Axion IA SAS — ${PHRASE}.`);
      expect(p).not.toHaveProperty("license");
      expect(p).not.toHaveProperty("acquireLicensePage");
    }
  });

  it("reconnue par le slug de l'image quand la traduction a le sien", () => {
    const image = { ...ligne(SLUGS_PHOTOS_FONDATEUR[0]!, "cc-by-4.0"), slug: "other-slug" };
    expect(estSousLicenceLibre(image)).toBe(false);
    expect(jsonLd(image)).not.toHaveProperty("license");
  });

  it("les autres fiches du dépôt restent en CC BY 4.0", () => {
    const autres = fiches.filter((f) => !estPhotoDuFondateur(f) && f.module !== "logo");
    expect(autres.length).toBeGreaterThan(50);
    for (const { slug } of autres) {
      expect(licenceAffichee(ligne(slug, "cc-by-4.0")), slug).toBe("cc-by-4.0");
      expect(jsonLd(ligne(slug, "cc-by-4.0")), slug).toHaveProperty("license");
    }
  });
});

describe("espace presse", () => {
  it("mêmes droits que les logos, plus de « libre »", () => {
    expect(MENTION_PHOTOS_PRESSE).toContain(PHRASE);
    expect(MENTION_PHOTOS_PRESSE_EN).toContain("All rights reserved");
    const portrait = PRESS_KIT_ASSETS.find((a) => a.id === "founder-photo");
    expect(portrait?.fr.description).toContain(PHRASE);
    for (const f of [
      "src/app/[locale]/presse/page.tsx",
      "src/app/[locale]/presse/_v2027/contenu-2027.ts",
      "src/content/press.ts",
      "src/content/presse-photos-fondateur.ts",
    ]) {
      expect(lire(f).toString("utf8"), f).not.toMatch(
        /libre (pour|d'utilisation)[^"]*presse|free (for editorial|to use for)/i,
      );
    }
  });
});

describe("mention écrite dans les fichiers", () => {
  const fichiers = [
    ...readdirSync(join(RACINE, "public/images"))
      .filter((f) => AU_NOM_DU_FONDATEUR.test(f))
      .map((f) => `images/${f}`),
    ...PHOTOS_PRESSE_FONDATEUR.flatMap((p) => [p.src.slice(1), p.telechargement.slice(1)]),
  ];

  it("chaque fichier hors lot est dans la liste à créditer", () => {
    const lots = fichesDuFondateur.map((f) => `images/${f.slug}`);
    const hors = fichiers.filter((f) => !lots.some((l) => f.startsWith(l)));
    expect(hors.sort()).toEqual(Object.keys(FICHIERS_PHOTOS_FONDATEUR).sort());
  });

  it.each(fichiers)("%s : réservé, jamais CC BY", (f) => {
    const lireXmp = f.endsWith(".avif")
      ? lireXmpAvif
      : f.endsWith(".jpg")
        ? lireXmpJpeg
        : lireXmpWebp;
    const xmp = lireXmp(lire(`public/${f}`)) ?? "";
    expect(xmp).toContain(PHRASE);
    expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(xmp).toContain("<plus:CopyrightOwnerName>Axion IA SAS</plus:CopyrightOwnerName>");
    expect(xmp).not.toMatch(/creativecommons|CC[ -]BY|WebStatement/i);
  });
});
