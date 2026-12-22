// @vitest-environment node
/**
 * N9 — /equipe/[slug] : les branches donnent « Accueil > Équipe > Nom ».
 * La branche « auteur » n'avait pas le niveau « Équipe ».
 * La branche « collaborateur publié » rend son fil dans le héros (maquettes : `filAriane`, « Accueil / Équipe / Prénom »,
 * vérifié par `hero-v2.spec.tsx`) ; son BreadcrumbList est dans le `@graph`. La page générique prend le même gabarit :
 * son fil est dans le héros aussi, plus de `<Breadcrumbs>` à part.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const PAGE = readFileSync(join(process.cwd(), "src/app/[locale]/equipe/[slug]/page.tsx"), "utf8");

describe("/equipe/[slug] — fil d'Ariane des branches", () => {
  // `<Breadcrumbs>` dans un commentaire n'est pas suivi d'un espace puis d'un attribut.
  const blocs = [...PAGE.matchAll(/<Breadcrumbs(?:\s[\s\S]*?)?\/>/g)].map((m) => m[0]);

  it("la page rend trois fils ; le collaborateur publié et la page générique les ont dans le héros", () => {
    expect(blocs).toHaveLength(3);
    expect(PAGE.match(/<ProfilCollaborateur\s+filAriane\b/g)).toHaveLength(2);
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
