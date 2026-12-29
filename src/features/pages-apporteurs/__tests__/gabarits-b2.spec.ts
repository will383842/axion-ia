/** Gabarits Profil, Métier, Situation et leurs illustrations (lot 0b2) : rendu, contrôle, couleurs, ouverture. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { casPublies } from "@/lib/cas-concrets/publication";

import { chiffresPages } from "../chiffres";
import { controler } from "../controle";
import { PageApporteurs } from "../gabarits/Page";
import { CATALOGUE, IllustrationHero, nomRetenu } from "../illustrations/catalogue";
import { sceneDeRang } from "../illustrations/Scenes";
import { ETIQUETTE_SITUATION, tournuresInterditesApporteurs } from "../mots-interdits";
import { blocagesOuverture } from "../publication";
import { entreeParSlug } from "../registre";
import { pageSchema } from "../types";
import { essaiMetier, essaiProfil, essaiSituation } from "./essais/gabarits-b2";
import pageModele from "../contenus/qui-peut-devenir-apporteur-d-affaires.json";
import { DOSSIER, OPTIONS, RACINE } from "./essais";

const rendre = async (brut: { slug: string }) => {
  const page = pageSchema.parse(brut);
  return renderToStaticMarkup(await PageApporteurs({ page, entree: entreeParSlug(page.slug)! }));
};

const compter = (html: string, motif: RegExp) => (html.match(motif) ?? []).length;

function communs(html: string, depuis: string) {
  expect(compter(html, /<h1/g)).toBe(1);
  // Bouton dans la première colonne du héros, avant l'illustration.
  const bouton = html.indexOf("aa-btn");
  expect(bouton).toBeGreaterThan(html.indexOf("aa-hero-t"));
  expect(bouton).toBeLessThan(html.indexOf("aa-vis"));
  expect(html).toContain(`/fr/appel/apporteur?depuis=${depuis}`);
  expect(html).toContain('data-feuille="/refonte/pages/pages-apporteurs-b2.css"');
  expect(html).not.toMatch(/emplacement|à créer|affiché seulement si|\{\{/i);
  // Aucun texte dans les dessins : les mots sont en HTML, à l'échelle commune.
  expect(html).not.toMatch(/<text[\s>]/);
}

/** Les essais portent leur gabarit ; challenges, premier client et questions, exigés partout, viennent d'une vraie page. */
const complet = <T extends object>(brut: T) => ({
  ...brut,
  chapo:
    "Une relation de travail suffit pour ouvrir la conversation : vous posez une question simple, vous écoutez, puis vous laissez au responsable le temps de réfléchir avant de transmettre ses coordonnées.",
  challenges: pageModele.challenges,
  ambiance: pageModele.ambiance,
  premierClient: pageModele.premierClient,
  questionsIntertitre: pageModele.questionsIntertitre,
  questions: pageModele.questions,
});

describe("contenus d'essai", () => {
  it.each([essaiProfil(), essaiMetier(), essaiSituation()])("$slug passe le contrôle", (brut) => {
    const [r] = controler([{ slug: brut.slug, brut: complet(brut) }], OPTIONS);
    expect(r!.erreurs).toEqual([]);
  });

  it("le fait du métier, que le contrôle ne lit pas encore, ne porte rien d'interdit", () => {
    expect(tournuresInterditesApporteurs(essaiMetier().faitMetier.texte)).toEqual([]);
  });

  it("Grenoble est permis parmi d'autres villes, jamais seul ni en tête", () => {
    expect(tournuresInterditesApporteurs("Lyon, Grenoble, Saint-Étienne et Annecy.")).toEqual([]);
    expect(tournuresInterditesApporteurs("Lyon, Grenoble et Annecy.")).toEqual([]);
    expect(tournuresInterditesApporteurs("Notre siège est à Grenoble.")).toContain("Grenoble");
    expect(tournuresInterditesApporteurs("Lyon, Grenoble, Annecy. Venez à Grenoble.")).toContain(
      "Grenoble",
    );
    // Deux listes dans le même texte : les deux sont permises.
    expect(
      tournuresInterditesApporteurs("Lyon, Grenoble, Annecy. Puis Lyon, Grenoble et Nancy."),
    ).toEqual([]);
  });

  it.each([
    "Bref, Grenoble, Lyon et Annecy.",
    "Ici, Grenoble et Axion-IA.com.",
    "Chez nous, Grenoble et Lyon.",
    "Lyon, Grenoble.",
    "Lyon, Grenoble vous attend.",
    "Lyon, Grenoble, Nous y sommes.",
    "Lyon, Grenoble et Nicéphore.",
  ])("Grenoble reste refusé hors d'une vraie liste de villes : %s", (texte) => {
    expect(tournuresInterditesApporteurs(texte)).toContain("Grenoble");
  });
});

describe("gabarit Profil", () => {
  it("carnet d'adresses et quatre gestes", async () => {
    const html = await rendre(essaiProfil());
    communs(html, "aa-prestataire-informatique");
    expect(html).toContain('data-dessin="carnet"');
    expect(html).toContain("<li>Clinique</li>");
    expect(compter(html, /class="aa-gestes-p"/g)).toBe(4);
    expect(html).toContain('aa-s-coches"');
  });

  it("le dessin suit le nombre de mots de la page", () => {
    const dessin = (mots: string[]) =>
      renderToStaticMarkup(
        createElement(IllustrationHero, { famille: "profil", nom: "carnet", mots, nombre: 4 }),
      );
    expect(compter(dessin(["a", "b", "c"]), /<line/g)).toBe(3);
    expect(compter(dessin(["a", "b", "c", "d", "e"]), /<line/g)).toBe(5);
  });
});

describe("dessins de héros", () => {
  const cas = (["profil", "metier"] as const).flatMap((famille) =>
    CATALOGUE[famille].map((nom) => ({ famille, nom })),
  );

  it.each(cas)("$famille « $nom » : son propre dessin, sans nombre faux", ({ famille, nom }) => {
    const dessin = (mots: string[]) =>
      renderToStaticMarkup(createElement(IllustrationHero, { famille, nom, mots, nombre: 4 }));
    const trois = dessin(["a", "b", "c"]);
    expect(trois).toContain(`data-dessin="${nom}"`);
    expect(trois).not.toMatch(/NaN|undefined|Infinity/);
    expect(dessin(["a", "b", "c", "d", "e"]).length).toBeGreaterThan(trois.length);
  });
});

describe("gabarit Métier", () => {
  it("sans cas publié : section des cas absente et ouverture refusée", async () => {
    const brut = essaiMetier();
    const html = await rendre(brut);
    communs(html, "aa-secteur-industrie");
    expect(html).toContain('data-dessin="atelier"');
    expect(html).toContain('class="aa-fait"');
    expect(html).not.toContain('class="aa-dossiers"');
    expect(html).not.toContain('id="cas"');
    const [r] = controler([{ slug: brut.slug, brut }], OPTIONS);
    expect(r!.blocages.join(" ")).toMatch(/cas/i);
  });

  it("deux cas ne suffisent pas à ouvrir", () => {
    const deux = casPublies()
      .slice(0, 2)
      .map((c) => c.id);
    const page = pageSchema.parse(essaiMetier(deux));
    const b = blocagesOuverture(page, entreeParSlug(page.slug)!, {
      droitVerifie: [],
      casPublie: OPTIONS.casPublie,
    });
    expect(b.join(" ")).toMatch(/cas/i);
  });

  it("avec trois cas publiés : trois dossiers liés", async () => {
    const trois = casPublies()
      .slice(0, 3)
      .map((c) => c.id);
    expect(trois).toHaveLength(3);
    const html = await rendre(essaiMetier(trois));
    expect(compter(html, /<a href="\/fr\/cas-concrets\//g)).toBeGreaterThanOrEqual(3);
    expect(html).toContain('class="aa-dossiers"');
  });

  it("le transport a son propre décor ; un nom inconnu retombe sur l'atelier", () => {
    expect(nomRetenu("metier", "plateforme")).toBe("plateforme");
    expect(nomRetenu("metier", "domaine")).toBe("domaine");
    expect(nomRetenu("metier", "magasin")).toBe("magasin");
    expect(nomRetenu("metier", "tournee")).toBe("tournee");
    expect(nomRetenu("metier", "guichet")).toBe("guichet");
    expect(nomRetenu("metier", "recu")).toBe(CATALOGUE.metier[0]);
  });
});

describe("gabarit Situation", () => {
  it("bandeau, planches dessinées, commission", async () => {
    const html = await rendre(essaiSituation());
    communs(html, "aa-situation-commercial");
    expect(html).toContain(ETIQUETTE_SITUATION.replace("'", "&#x27;"));
    expect(html.indexOf('class="aa-bandeau"')).toBeLessThan(html.indexOf('class="aa-hero"'));
    expect(compter(html, /data-scene="/g)).toBe(5);
    expect(html).toContain('data-stations="3"');
    expect(html).toContain('class="aa-formule"');
  });

  it("la première scène montre une entreprise structurée", () => {
    expect(sceneDeRang(0)).toBe("siege");
  });

  it("montants éteints : aucun montant", async () => {
    const page = pageSchema.parse(essaiSituation());
    const html = renderToStaticMarkup(
      await PageApporteurs({
        page,
        entree: entreeParSlug(page.slug)!,
        chiffres: chiffresPages(false),
      }),
    );
    expect(html).not.toMatch(/€/);
  });
});

/** Fichiers du lot : aucune couleur écrite (hex, rgb, hsl, nom CSS) et aucune taille de caractère. */
const enDur = (src: string): string[] =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .match(
      /#[0-9a-fA-F]{3,8}(?![\w-])|rgba?\(|hsla?\(|\b(?:fill|stroke)="(?!none|currentColor)[^"]*"|fontSize|font-size="|:\s*(?:white|black|blue|red|navy)\b/g,
    ) ?? [];

describe.each(["Profil", "Metier", "Situation"])("%s : aucune couleur en dur", (nom) => {
  it("gabarit, illustrations et feuille", () => {
    const illustrations = join(DOSSIER, "illustrations");
    const fichiers = [
      join(DOSSIER, "gabarits", `${nom}.tsx`),
      join(DOSSIER, "gabarits", "CadreB2.tsx"),
      ...readdirSync(illustrations).map((f) => join(illustrations, f)),
    ];
    for (const f of fichiers) expect(enDur(readFileSync(f, "utf8")), f).toEqual([]);
    const css = readFileSync(join(RACINE, "public/refonte/pages/pages-apporteurs-b2.css"), "utf8");
    expect(enDur(css.replace(/(?<![-\w])font-size\s*:[^;]+;/g, ""))).toEqual([]);
    expect(css).not.toMatch(/--color-(primary|info|accent)/);
    expect(css).toContain(`aa--${nom.toLowerCase()}`);
  });
});

describe("la règle des couleurs rougit", () => {
  it.each(['<rect fill="#000" />', "a{color:rgb(0 0 0)}", '<path stroke="blue" />'])("%s", (s) => {
    expect(enDur(s)).not.toEqual([]);
  });
});
