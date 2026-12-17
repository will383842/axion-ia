// @vitest-environment node
/**
 * N9 — /equipe/[slug] : les 4 branches donnent « Accueil > Équipe > Nom ».
 * La branche « auteur » n'avait pas le niveau « Équipe ».
 * La branche « collaborateur publié » rend son fil dans le héros (maquettes : `filAriane`, « Accueil / Équipe / Prénom »,
 * vérifié par `hero-v2.spec.tsx`) ; son BreadcrumbList est dans le `@graph`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const PAGE = readFileSync(join(process.cwd(), "src/app/[locale]/equipe/[slug]/page.tsx"), "utf8");

describe("/equipe/[slug] — fil d'Ariane des 4 branches", () => {
  // `<Breadcrumbs>` dans un commentaire n'est pas suivi d'un espace puis d'un attribut.
  const blocs = [...PAGE.matchAll(/<Breadcrumbs(?:\s[\s\S]*?)?\/>/g)].map((m) => m[0]);

  it("la page rend quatre fils (dont la page provisoire), le cinquième est dans le héros du collaborateur", () => {
    expect(blocs).toHaveLength(4);
    expect(PAGE).toMatch(/<ProfilCollaborateur\s+filAriane\b/);
  });

  it("chaque fil place « Équipe » (/equipe) avant le nom", () => {
    for (const b of blocs) {
      const iEquipe = b.indexOf(`href: "/equipe", label: "Équipe"`);
      const iNom = b.indexOf("href: `/equipe/");
      expect(iEquipe).toBeGreaterThan(-1);
      expect(iNom).toBeGreaterThan(iEquipe);
    }
  });
});
