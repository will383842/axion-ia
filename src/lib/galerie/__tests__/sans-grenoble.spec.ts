import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { sansGrenobleHorsSaFiche } from "@/lib/galerie/sans-grenoble";

const liee = (
  slug: string,
  title: string,
  targetCity: string | null = null,
  geoPlacename: string | null = null,
) => ({
  targetCity,
  geoPlacename,
  translations: [{ languageCode: "fr", slug, title }],
});

const LYON = liee("consultant-ia-lyon", "Consultant IA à Lyon", "Lyon");
const LIEES = [
  LYON,
  liee("consultant-ia-grenoble", "Consultant IA"),
  liee("consultant-ia-isere", "Consultant IA à Grenoble"),
  liee("consultant-ia-isere-2", "Consultant IA", "Grenoble"),
  liee("atelier-ia", "Atelier des entreprises grenobloises"),
  // Connue par son seul lieu géographique.
  liee("atelier-ia-isere", "Atelier en Isère", null, "Grenoble, France"),
];

describe("sansGrenobleHorsSaFiche", () => {
  it("fiche d'une autre ville : slug, ville, lieu ou titre Grenoble retirés", () => {
    const fiche = { slug: "consultant-ia-paris", targetCity: "Paris", geoPlacename: null };
    expect(sansGrenobleHorsSaFiche(LIEES, fiche)).toEqual([LYON]);
  });

  it("fiche de Grenoble (par la ville ou le slug) : rien n'est retiré", () => {
    for (const fiche of [
      { slug: "x", targetCity: null, geoPlacename: "Grenoble, France" },
      { slug: "consultant-ia-grenoble", targetCity: null, geoPlacename: null },
    ]) {
      expect(sansGrenobleHorsSaFiche(LIEES, fiche)).toEqual(LIEES);
    }
  });

  it("la page applique le filtre aux images similaires", () => {
    const page = readFileSync(
      path.join(process.cwd(), "src/app/[locale]/galerie/[slug]/page.tsx"),
      "utf8",
    );
    expect(page).toContain("sansGrenobleHorsSaFiche(relatedBrutes,");
  });
});

describe("hub /galerie", () => {
  it("n'applique pas ce filtre : Grenoble y est listée comme les autres villes", () => {
    const page = readFileSync(
      path.join(process.cwd(), "src/app/[locale]/galerie/page.tsx"),
      "utf8",
    );
    expect(page).not.toContain("sans-grenoble");
  });
});
