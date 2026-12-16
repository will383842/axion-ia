import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Audit UI console apporteurs, lot L12 (2026-12-04).
 *
 * Le layout admin masque l'en-tête et le pied de page PUBLICS par du CSS. Il les
 * visait par une classe de couleur (`footer.bg-mocha-rich`) : le pied public est
 * passé à `bg-sand`, le sélecteur n'a plus rien trouvé, et les liens publics
 * (« Mentions légales »…) se sont affichés sous chaque page de la console, sans
 * qu'aucun test ne rougisse. Le layout vise maintenant un attribut stable.
 */
const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), "utf8");

const LAYOUT = lire("src/app/[locale]/(admin)/[adminPrefix]/layout.tsx");
const PUBLICS: Record<string, string> = {
  "pied-public": lire("src/components/nav/Footer.tsx"),
  "entete-public": lire("src/components/nav/Header.tsx"),
};

describe("console admin : le shell public est masqué par un attribut stable", () => {
  const cibles = [...LAYOUT.matchAll(/\[data-chrome="([a-z-]+)"\]/g)].map((m) => m[1] ?? "");

  it("le layout admin cible le pied et l'en-tête publics", () => {
    expect(new Set(cibles)).toEqual(new Set(["pied-public", "entete-public"]));
  });

  it.each(Object.keys(PUBLICS))('`data-chrome="%s"` existe dans le composant public', (nom) => {
    expect(PUBLICS[nom]).toContain(`data-chrome="${nom}"`);
  });

  it("chaque attribut visé par le layout existe dans un composant public", () => {
    for (const c of cibles) expect(PUBLICS[c], `data-chrome="${c}" introuvable`).toBeDefined();
  });

  it("le layout ne vise plus le pied public par sa couleur", () => {
    expect(LAYOUT).not.toMatch(/footer\.bg-/);
    expect(LAYOUT).not.toMatch(/header\.bg-terracotta/);
  });
});

describe("aucun fichier de src/ ne masque le chrome public par sa couleur", () => {
  const fichiers: string[] = [];
  const parcourir = (dir: string) => {
    for (const nom of readdirSync(dir)) {
      const chemin = join(dir, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else if (/\.(tsx?|css)$/.test(nom) && !/\.spec\./.test(nom)) fichiers.push(chemin);
    }
  };
  parcourir(join(process.cwd(), "src"));

  it("ni `footer.bg-mocha-rich` ni `header.bg-terracotta` comme sélecteur", () => {
    const fautifs = fichiers.filter((f) =>
      /(footer\.bg-mocha-rich|header\.bg-terracotta)/.test(readFileSync(f, "utf8")),
    );
    expect(fautifs).toEqual([]);
  });
});
