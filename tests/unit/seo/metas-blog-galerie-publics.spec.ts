// Fiche corr-metas-blog-galerie : titres et descriptions du blog, de la galerie et des
// catégories ouverts à tous les dirigeants (R10) ; l'effectif cible vient de la source unique.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EFFECTIF_CIBLE } from "@/content/offre";

const lire = (p: string): string => readFileSync(join(process.cwd(), p), "utf-8");

const FICHIERS = [
  "src/app/[locale]/blog/_views/BlogListingView.tsx",
  "src/app/[locale]/blog/categorie/[slug]/page.tsx",
  "src/app/[locale]/blog/categorie/page.tsx",
  "src/app/[locale]/galerie/hub-contenu.ts",
  "src/server/content-gen/lib/category-hub-content.ts",
  "src/server/content-gen/lib/category-descriptions.ts",
];

describe("blog, galerie, catégories : publics ouverts", () => {
  it.each(FICHIERS)("%s : aucun « TPE et PME » fermant", (f) => {
    expect(lire(f)).not.toMatch(/TPE et (les )?PME|TPE et de PME/);
  });

  it("le titre du blog est ouvert, ≤ 60 caractères, séparateur « · »", () => {
    const t = lire("src/app/[locale]/blog/_views/BlogListingView.tsx");
    expect(t).toContain("Blog IA pour les dirigeants et les équipes · Axion-IA");
    expect("Blog IA pour les dirigeants et les équipes · Axion-IA.com".length).toBeLessThanOrEqual(
      60,
    );
    expect(t).not.toMatch(/ \| Axion/);
  });

  it("la galerie lit l'effectif cible dans la source unique, sans « 2 à 250 » écrit en dur", () => {
    const t = lire("src/app/[locale]/galerie/hub-contenu.ts");
    expect(t).toContain("${EFFECTIF_CIBLE}");
    expect(t).not.toContain("2 à 250");
    expect(EFFECTIF_CIBLE).toContain("2 à 250");
  });
});
