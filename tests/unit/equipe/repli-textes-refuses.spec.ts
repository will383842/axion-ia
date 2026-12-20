import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { LIGNE_REPLI } from "@/lib/equipe/repli-fiche-regles";

const RACINE = process.cwd();
const REFUSES =
  /n'est plus en ligne|plus en ligne|introuvable|\b404\b|supprim|n'existe plus|plus disponible|n'est pas disponible/i;

function fichiers(dossier: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dossier)) {
    if (nom === "__tests__") continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiers(chemin));
    else if (/\.(ts|tsx)$/.test(nom)) sortie.push(chemin);
  }
  return sortie;
}

/** Les textes entre guillemets ou accents graves, hors commentaires. */
function textes(source: string): string[] {
  const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  return [...sansCommentaires.matchAll(/(["`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]!);
}

describe("renvoi d'une fiche : aucun texte qui dit que la page a disparu", () => {
  const cibles = [
    join(RACINE, "src/lib/equipe/repli-fiche-regles.ts"),
    join(RACINE, "src/features/unified-contact/actions-equipe.ts"),
    ...fichiers(join(RACINE, "src/app/[locale]/equipe/[slug]")),
  ];

  it.each(cibles.map((c) => [c.replace(RACINE, ""), c]))("%s", (_n, chemin) => {
    const fautifs = textes(readFileSync(chemin!, "utf8")).filter((t) => REFUSES.test(t));
    expect(fautifs).toEqual([]);
  });

  it("la ligne affichée au client", () => {
    expect(LIGNE_REPLI).toContain("Axion-IA.com");
    expect(LIGNE_REPLI).not.toMatch(REFUSES);
    expect(LIGNE_REPLI).not.toMatch(/retir|résili|suspendu|bloqu|parti/i);
  });
});

describe("la ligne discrète de /contact", () => {
  it.each(["src/app/[locale]/contact/page.tsx", "src/app/[locale]/contact/_v2027/Corps.tsx"])(
    "%s : masquée par défaut, affichée par :target, sans JavaScript",
    (f) => {
      const s = readFileSync(join(RACINE, f), "utf8");
      expect(s).toContain("hidden text-sm group-target:block");
      expect(s).toContain("{LIGNE_REPLI}");
      expect(s).toContain('id="formulaire"');
      expect(s).toMatch(/className="[^"]*\bgroup\b/);
      expect(s).not.toMatch(/"use client"/);
    },
  );
});
