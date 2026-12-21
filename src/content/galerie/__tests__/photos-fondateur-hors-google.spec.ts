/**
 * Photos du fondateur : hors de Google, de Google Images, sans téléchargement (21/12/2026).
 * Règle par préfixe de slug, en une seule fonction pure.
 */
import { describe, expect, it } from "vitest";

import {
  fichierEstPhotoFondateurHorsGoogle,
  imageEstPhotoFondateurHorsGoogle,
  slugEstPhotoFondateurHorsGoogle,
} from "@/content/galerie/photos-fondateur-hors-google";
import { isGalleryPageIndexable } from "@/server/image-bank/indexabilite";

const W = "williams-jullin-";
const A = "axion-ia-williams-jullin-";
const LES_14 = [
  `${W}portrait-sur-une-terrasse`,
  `${W}portrait-en-chemise-noire`,
  `${W}portrait-a-son-bureau`,
  `${W}portrait-pres-d-un-muret-de-pierre`,
  `${W}portrait-au-bord-de-la-mer`,
  `${W}entretien-en-etablissement-de-sante`,
  `${W}reunion-de-travail-en-salle-de-reunion`,
  `${A}journee-ia-sante`,
  `${A}plans-atelier-menuiserie`,
  `${A}reunion-dirigeant`,
  `${A}presentation-ia-controle-qualite-industrie`,
  `${A}discussion-atelier-bureau`,
  `${A}visite-atelier-industriel-tablette`,
  `${A}echange-atelier-ceramique`,
];
const LONG = "x".repeat(120);
const HORS_VILLE = { module: null, targetCity: null, geoPlacename: null };

describe("règle par préfixe", () => {
  it("reconnaît les 14 slugs et toute photo future au même préfixe", () => {
    for (const s of LES_14) expect(slugEstPhotoFondateurHorsGoogle(s), s).toBe(true);
    expect(slugEstPhotoFondateurHorsGoogle(`${W}une-future-photo`)).toBe(true);
    expect(slugEstPhotoFondateurHorsGoogle(`${A}une-future-photo`)).toBe(true);
  });

  it("ne touche ni la fiche équipe, ni le portrait presse, ni les autres images", () => {
    for (const s of [
      "williams",
      "axion-ia-fondateur-williams-jullin-portrait-professionnel",
      "axion-ia-williams-jullin-fondateur-portrait".replace("williams-jullin-", "x-"),
      "axion-ia-audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie",
      "portrait-williams-jullin",
    ]) {
      expect(slugEstPhotoFondateurHorsGoogle(s), s).toBe(false);
    }
    expect(slugEstPhotoFondateurHorsGoogle(null)).toBe(false);
    expect(slugEstPhotoFondateurHorsGoogle(undefined)).toBe(false);
  });

  it("reconnaît le fichier, avec chemin, URL et ?v=", () => {
    expect(fichierEstPhotoFondateurHorsGoogle(`images/${A}reunion-dirigeant.webp`)).toBe(true);
    expect(
      fichierEstPhotoFondateurHorsGoogle(
        `https://axion-ia.com/images/${A}reunion-dirigeant.avif?v=ab`,
      ),
    ).toBe(true);
    expect(
      fichierEstPhotoFondateurHorsGoogle(
        "/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg",
      ),
    ).toBe(false);
    expect(fichierEstPhotoFondateurHorsGoogle("/image-bank/abc/image-lg.webp")).toBe(false);
  });

  it("un slug EN sans préfixe est rattrapé par la traduction FR, le slug canonique ou le fichier", () => {
    expect(
      imageEstPhotoFondateurHorsGoogle({
        slug: "founder-on-a-terrace",
        translations: [{ slug: "founder-on-a-terrace" }, { slug: `${W}portrait-sur-une-terrasse` }],
      }),
    ).toBe(true);
    expect(
      imageEstPhotoFondateurHorsGoogle({ slug: "x", slugCanonique: `${A}reunion-dirigeant` }),
    ).toBe(true);
    expect(imageEstPhotoFondateurHorsGoogle({ slug: "x", filePath: `images/${A}y.webp` })).toBe(
      true,
    );
    expect(imageEstPhotoFondateurHorsGoogle({ slug: "x", translations: [{ slug: "y" }] })).toBe(
      false,
    );
  });
});

describe("indexation (page, plans du site d'images, llms.txt, liens croisés)", () => {
  it("les 14 fiches ne sont jamais indexables, même substantielles", () => {
    for (const slug of LES_14) {
      expect(isGalleryPageIndexable("fr", { slug, description: LONG }, HORS_VILLE), slug).toBe(
        false,
      );
    }
  });

  it("un slug EN différent ne les fait pas revenir (via les traductions ou le fichier)", () => {
    const tr = { slug: "founder-portrait", description: LONG };
    expect(
      isGalleryPageIndexable("fr", tr, {
        ...HORS_VILLE,
        translations: [{ slug: `${W}portrait-au-bord-de-la-mer` }],
      }),
    ).toBe(false);
    expect(
      isGalleryPageIndexable("fr", tr, {
        ...HORS_VILLE,
        filePath: `images/${A}journee-ia-sante.webp`,
      }),
    ).toBe(false);
  });

  it("une autre image reste indexable", () => {
    expect(
      isGalleryPageIndexable(
        "fr",
        {
          slug: "axion-ia-audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie",
          description: LONG,
        },
        { ...HORS_VILLE, filePath: "images/autre.webp", translations: [{ slug: "autre" }] },
      ),
    ).toBe(true);
  });
});
