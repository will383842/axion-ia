/**
 * Le crédit que la page légale demande d'indiquer est celui que les pages d'images affichent.
 */
import { describe, expect, it } from "vitest";

import { getLegal } from "@/content/legal";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { FOUNDER } from "@/lib/brand";
import { ANCRE_LICENCE_IMAGES } from "@/lib/licence-images";

import { CREDIT_ORGANISATION, resolveCreditLine } from "../services/image-seo.service";

const CREDIT_DEMANDE = {
  fr: /indiquer le crédit « ([^»]+) »/,
  en: /give the credit "([^"]+)"/,
} as const;

describe("crédit des images : page légale et pages d'images", () => {
  it.each(["fr", "en"] as const)("%s : le même crédit", (langue) => {
    const section = getLegal("mentions-legales")[langue].sections.find(
      (s) => s.anchor === ANCRE_LICENCE_IMAGES,
    );
    const credit = section?.body.match(CREDIT_DEMANDE[langue])?.[1];
    expect(credit).toBe(resolveCreditLine(CREDIT_ORGANISATION));
    // Le nom légal reste : il dit qui a créé les images.
    expect(section?.body).toContain(IDENTITE_LEGALE.legalName);
  });

  it.each([
    [
      "fr",
      "où n'apparaît aucune personne",
      `hors logos, images faites avec une intelligence artificielle, images où apparaît ${FOUNDER.fullName} et images bâties sur une photographie de tiers, sont mises à disposition sous licence Creative Commons Attribution 4.0`,
      "Les logos d'Axion-IA.com sont soumis à tous droits réservés, usage de presse et de citation autorisé.",
      "Les images faites avec une intelligence artificielle n'annoncent aucune licence.",
    ],
    [
      "en",
      "that show no person",
      `other than logos, images made with artificial intelligence, images showing ${FOUNDER.fullName} and images built on a third-party photograph, are made available under the Creative Commons Attribution 4.0 licence`,
      "Axion-IA.com logos are all rights reserved, press and quotation use permitted.",
      "Images made with artificial intelligence carry no announced licence.",
    ],
  ] as const)("%s : portée de la CC BY et droits du logo", (langue, ancien, ccBy, logo, ia) => {
    const corps = getLegal("mentions-legales")[langue].sections.find(
      (s) => s.anchor === ANCRE_LICENCE_IMAGES,
    )?.body;
    expect(corps).not.toContain(ancien);
    expect(corps).toContain(ccBy);
    expect(corps).toContain(logo);
    expect(corps).toContain(ia);
  });
});
