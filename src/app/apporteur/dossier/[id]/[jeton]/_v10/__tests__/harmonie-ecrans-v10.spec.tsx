// Harmonie entre les écrans du nouvel espace : ce qu'une vue seule ne montre pas. Aucune donnée réelle.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TetePremierJour } from "../accueil/AccueilPremierJour";
import { OngletsSoulignes } from "../blocs/OngletsSoulignes";
import { TEXTES_ACCUEIL_V10 } from "../textes-v10/accueil";
import { TEXTES_KIT } from "../textes-v10/kit-imprimer";
import { TEXTES_SUPPORTS } from "../textes-v10/supports";

const V10 = join(__dirname, "..");
const lire = (f: string) => readFileSync(join(V10, f), "utf8");

describe("harmonie des écrans du nouvel espace", () => {
  it("« Mes supports » : jamais deux onglets du même nom", () => {
    const noms = [
      ...Object.values(TEXTES_SUPPORTS.onglets),
      TEXTES_SUPPORTS.ancres.reseaux,
      TEXTES_KIT.onglet,
    ];
    expect(new Set(noms).size).toBe(noms.length);
  });

  it("l'accueil compte les réservées ET les protégées : il le dit", () => {
    expect(TEXTES_ACCUEIL_V10.declareesEtProtegees(10, 7)).toBe(
      "10 déclarées, 7 réservées ou protégées",
    );
    expect(TEXTES_ACCUEIL_V10.declareesEtProtegees(1, 1)).toBe(
      "1 déclarée, 1 réservée ou protégée",
    );
  });

  it("un titre de page a partout la même taille", () => {
    expect(lire("CadreV10.tsx")).toContain('<h1 className="sb-titre-page font-extrabold">');
    const html = renderToStaticMarkup(
      <TetePremierJour
        contexte={{ mode: "apporteur", id: "x", jeton: "y", base: "/e" }}
        titre="Bienvenue Camille"
      />,
    );
    expect(html).toMatch(/<h1 class="sb-titre-page[^>]*>Bienvenue <em data-accent="">Camille/);
  });

  it("les onglets d'une rubrique viennent après le bloc de tête, sur chaque écran", () => {
    // « Trouver » a sa propre entrée de menu : il ne porte plus les onglets d'une autre rubrique.
    expect(lire("annuaire/VueTrouver.tsx")).not.toContain("OngletsEntreprises");
    const carnet = lire("carnet/VueCarnet.tsx");
    expect(carnet.indexOf("sb-carnet-tete")).toBeLessThan(carnet.indexOf("{onglets}"));
  });

  it("les onglets au repos ont le fond sable, l'ouvert le fond mocha", () => {
    const html = renderToStaticMarkup(
      <OngletsSoulignes
        etiquette="Rubrique"
        onglets={[
          { href: "#a", libelle: "A", actif: true },
          { href: "#b", libelle: "B" },
        ]}
      />,
    );
    expect(html).toMatch(/aria-current="page"[^>]*bg-mocha/);
    expect(html).toMatch(/href="#b"[^>]*bg-sand/);
  });

  it("la pile d'images du kit tient dans son bloc : cinq vignettes, sous 100 %", () => {
    const m = /w-\[(\d+)%\] \$\{i \? "-ml-\[(\d+)%\]"/.exec(lire("supports/KitImprimer.tsx"));
    expect(m).not.toBeNull();
    expect(5 * Number(m![1]) - 4 * Number(m![2])).toBeLessThan(97);
  });

  it("le mot d'accent d'un titre posé sur un bloc prend la couleur lisible de ce bloc", () => {
    const css = readFileSync(join(process.cwd(), "src/app/apporteur/espace-apporteur.css"), "utf8");
    const regle = /\[data-cadre-v10\] \.sb-bloc h1 em\[data-accent\],[^}]*\}/.exec(css)?.[0] ?? "";
    expect(regle).toContain("color: var(--sb-accent");
  });
});
