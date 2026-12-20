import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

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
});

describe("/contact : aucune ligne ajoutée par le renvoi (CLS = 0)", () => {
  it.each(["src/app/[locale]/contact/page.tsx", "src/app/[locale]/contact/_v2027/Corps.tsx"])(
    "%s : aucun bloc masqué puis révélé par :target",
    (f) => {
      const s = readFileSync(join(RACINE, f), "utf8");
      expect(s).not.toContain("group-target");
      expect(s).not.toContain("LIGNE_REPLI");
    },
  );
});
