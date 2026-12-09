// @vitest-environment node
/**
 * N9 — /equipe/[slug] : les 4 branches donnent « Accueil > Équipe > Nom ».
 * La branche « auteur » n'avait pas le niveau « Équipe ».
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const PAGE = readFileSync(join(process.cwd(), "src/app/[locale]/equipe/[slug]/page.tsx"), "utf8");

describe("/equipe/[slug] — fil d'Ariane des 4 branches", () => {
  // `<Breadcrumbs>` dans un commentaire n'est pas suivi d'un espace puis d'un attribut.
  const blocs = [...PAGE.matchAll(/<Breadcrumbs(?:\s[\s\S]*?)?\/>/g)].map((m) => m[0]);

  it("la page rend quatre fils", () => {
    expect(blocs).toHaveLength(4);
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
