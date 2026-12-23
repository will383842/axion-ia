/**
 * Le crédit que la page légale demande d'indiquer est celui que les pages d'images affichent.
 */
import { describe, expect, it } from "vitest";

import { getLegal } from "@/content/legal";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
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
});
