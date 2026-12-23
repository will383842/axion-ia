// V6b : bornes des titres et descriptions des pages touchées par la vague.
// Titre ≤ 60 caractères MARQUE COMPRISE (« · Axion-IA » ajouté par le gabarit si absent) ;
// description ≤ META_DESCRIPTION_MAX.

import { describe, it, expect } from "vitest";
import { META_DESCRIPTION_MAX } from "@/lib/seo";
import { BESOINS } from "@/content/videos/besoins";
import { THEMES } from "@/content/videos/themes";
import { BAROMETRE_DESCRIPTION, BAROMETRE_TITRE_META } from "@/content/barometre-2027/donnees";
import { textesPageGuide } from "@/content/guide-ia-page";
import { TITRE_PAGE, DESCRIPTION_PAGE } from "@/content/score-ia-pme/textes";
import { TITRE as TITRE_CARTO, DESCRIPTION_META } from "@/app/[locale]/cartographie/contenu";
import { HUB_GENERAL_FR } from "@/app/[locale]/galerie/hub-contenu";
import { LIVRES } from "@/content/livres";

const MARQUE = " · Axion-IA";
const complet = (t: string) => (t.includes("Axion-IA") ? t : `${t}${MARQUE}`);

const guide = textesPageGuide("fr");

const PAGES: ReadonlyArray<{ nom: string; titre: string; description: string }> = [
  {
    nom: "baromètre",
    titre: complet(BAROMETRE_TITRE_META),
    description: BAROMETRE_DESCRIPTION,
  },
  { nom: "guide-ia", titre: complet(guide.meta.title), description: guide.meta.description },
  { nom: "diagnostic", titre: complet(TITRE_PAGE), description: DESCRIPTION_PAGE },
  { nom: "cartographie", titre: complet(TITRE_CARTO), description: DESCRIPTION_META },
  ...BESOINS.map((b) => ({
    nom: `besoin ${b.slug}`,
    titre: complet(b.titreSeo),
    description: b.description,
  })),
  ...THEMES.map((t) => ({
    nom: `thème ${t.slug}`,
    titre: complet(t.titreSeo ?? `Vidéos ${t.libelle}`),
    description: t.description,
  })),
  ...LIVRES.flatMap((l) =>
    l.metaDescription === undefined
      ? []
      : [
          {
            nom: `livre ${l.slug}`,
            titre: complet(`${l.title} : ${l.subtitle}`),
            description: l.metaDescription,
          },
        ],
  ),
];

describe("V6b · longueurs des titres et descriptions", () => {
  it.each(PAGES)("$nom : titre ≤ 60", ({ titre }) => {
    expect(titre.length).toBeLessThanOrEqual(60);
  });
  it.each(PAGES)("$nom : description ≤ META_DESCRIPTION_MAX", ({ description }) => {
    expect(description.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
  });
});

// Galerie : seule la description est reprise (le titre « … images IA … » est refusé par le
// critère 3 de `hub-textes.spec.tsx`, le titre actuel est donc gardé).
describe("V6b · galerie", () => {
  it("description ≤ META_DESCRIPTION_MAX", () => {
    expect(HUB_GENERAL_FR.meta.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
  });
});
