// @vitest-environment node
/**
 * Décision du propriétaire (22/12/2026) : toute photo où apparaît Williams Jullin est « tous droits
 * réservés », sans autorisation de presse ni de citation (mentions légales) ; les autres restent en CC BY.
 * La liste est explicite : ce test rougit si une donnée du dépôt au nom du fondateur y manque.
 */
import { imageEstFaiteParIa } from "@/content/galerie/images-ia";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { THEME_DES_IMAGES, VITRINES } from "@/content/galerie/classement";
import { FICHIERS_PHOTOS_FONDATEUR } from "@/content/galerie/fichiers-photos-fondateur";
import {
  estFichierPhotoDuFondateur,
  estPhotoDuFondateur,
  SLUGS_PHOTOS_FONDATEUR,
} from "@/content/galerie/photos-fondateur";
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
  LICENCE_TOUS_DROITS_RESERVES,
  licenceAffichee,
} from "../droits-reserves";
import { buildPageImageGraphJsonLd } from "@/lib/seo";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";
import { proprietesLicence } from "../services/image-seo.service";
import { ensureAsciiSlug } from "../utils/slug";
import { lireXmpAvif } from "../xmp-avif";
import { lireXmpJpeg } from "../xmp-jpeg";
import { lireXmpWebp } from "../xmp-webp";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

const RACINE = process.cwd();
const lire = (rel: string) => readFileSync(join(RACINE, rel));
const json = <T>(rel: string) => JSON.parse(lire(rel).toString("utf8")) as T;
const AU_NOM_DU_FONDATEUR = /williams-jullin/;
const PHRASE = "Tous droits réservés";
/** Aucune autorisation ajoutée : ni presse, ni citation. */
const AUTORISATION =
  /usage de presse|citation autoris|press and quotation|libre (pour|d'utilisation)[^"]*presse|free (for editorial|to use for)/i;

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
    ["textes écrits dans le code", Object.keys(TEXTES_PHOTOS_FONDATEUR), 13],
    [
      "manifeste des portraits",
      json<{ photos: Array<{ titre: string }> }>(
        "prisma/seeds/image-bank/manifeste-photos-fondateur.json",
      ).photos.map((p) => ensureAsciiSlug(p.titre)),
      6,
    ],
    ["images retirées", SLUGS_IMAGES_RETIREES.filter((s) => AU_NOM_DU_FONDATEUR.test(s)), 2],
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
      14,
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
      expect(licenceAffichee(image)).toBe(LICENCE_TOUS_DROITS_RESERVES);
      expect(estSousLicenceLibre(image)).toBe(false);
      const p = jsonLd(image);
      expect(p["copyrightNotice"]).toBe(`© 2026 Axion IA SAS — ${PHRASE}.`);
      expect(p["license"]).toBe(urlLicenceDesImages());
      expect(p["acquireLicensePage"]).toBe(urlContactLicenceImages());
    }
  });

  it("reconnue par le slug de l'image quand la traduction a le sien", () => {
    const image = { ...ligne(SLUGS_PHOTOS_FONDATEUR[0]!, "cc-by-4.0"), slug: "other-slug" };
    expect(estSousLicenceLibre(image)).toBe(false);
    expect(jsonLd(image)["license"]).toBe(urlLicenceDesImages());
  });

  it("les autres fiches du dépôt restent en CC BY 4.0", () => {
    // Les images faites par IA ont leur propre règle : `images-ia-sans-licence.spec.tsx`.
    const autres = fiches.filter(
      (f) => !estPhotoDuFondateur(f) && f.module !== "logo" && !imageEstFaiteParIa(f.slug),
    );
    expect(autres.length).toBeGreaterThan(50);
    for (const { slug } of autres) {
      expect(licenceAffichee(ligne(slug, "cc-by-4.0")), slug).toBe("cc-by-4.0");
      expect(jsonLd(ligne(slug, "cc-by-4.0")), slug).toHaveProperty("license");
    }
  });
});

describe("espace presse", () => {
  it("tous droits réservés, accord écrit préalable, comme les mentions légales", () => {
    expect(MENTION_PHOTOS_PRESSE).toMatch(/tous droits réservés.*accord écrit préalable/);
    expect(MENTION_PHOTOS_PRESSE_EN).toMatch(/all rights reserved.*prior written consent/);
    const mentions = lire("src/content/legal.ts").toString("utf8");
    expect(mentions).toContain("leur reproduction demande notre accord écrit préalable");
    const portrait = PRESS_KIT_ASSETS.find((a) => a.id === "founder-photo");
    expect(portrait?.fr.description).toContain(PHRASE);
    for (const f of [
      "src/app/[locale]/presse/page.tsx",
      "src/app/[locale]/presse/_v2027/contenu-2027.ts",
      "src/content/press.ts",
      "src/content/presse-photos-fondateur.ts",
    ]) {
      expect(lire(f).toString("utf8"), f).not.toMatch(AUTORISATION);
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
    expect(xmp).not.toMatch(AUTORISATION);
  });
});

describe("portraits hors de la galerie (`/illustrations/…`)", () => {
  const images = PAGE_IMAGES_MANIFEST.flatMap((p) => p.images);
  /** Il est nommé dans le titre de l'image : il est dessus. */
  const portraits = images.filter((i) => /williams/i.test(i.nameFr));

  it("chaque portrait du manifeste est reconnu à son fichier, et lui seul", () => {
    expect(portraits).toHaveLength(7);
    expect(portraits.filter((i) => !estFichierPhotoDuFondateur(i.src))).toEqual([]);
    expect(estFichierPhotoDuFondateur("/illustrations/home-bandeau-team.avif")).toBe(false);
  });

  it.each(["fr", "en"] as const)("JSON-LD des pages (%s) : aucun portrait en CC BY", (locale) => {
    const noeuds = PAGE_IMAGES_MANIFEST.flatMap(
      ({ path }) => buildPageImageGraphJsonLd({ locale, path })?.["@graph"] ?? [],
    );
    const vus = noeuds.filter((n) => estFichierPhotoDuFondateur(n.contentUrl));
    expect(vus).toHaveLength(7);
    for (const n of vus) {
      expect(n.license).toBe(urlLicenceDesImages());
      expect(n.acquireLicensePage).toBe(urlContactLicenceImages());
      expect(n.copyrightNotice).toMatch(/— (Tous droits réservés|All rights reserved)$/);
      expect(JSON.stringify(n)).not.toMatch(/creativecommons|CC BY/i);
    }
    const autre = noeuds.find((n) => n.contentUrl.endsWith("-couverture.avif"));
    expect(autre).toHaveProperty("license", "https://creativecommons.org/licenses/by/4.0/");
  });
});
