/**
 * Accueil v2027 (famille 2) : le corps, serveur seulement, derrière l'interrupteur.
 * - garde des valeurs interdites (registre) sur les sources ET sur le HTML rendu ;
 * - aucun prix, seuil ni délai retapé : jetons résolus depuis les sources ;
 * - un seul H1 (mot-clé de la fiche SEO), FAQ visible = FAQPage ;
 * - tous les liens internes pointent une page sur disque ou une redirection ;
 * - interrupteur : `page.tsx` choisit par `pageNouvelle("accueil", …)`, sans import statique de `_v2027` ;
 * - feuille statique : aucun hex, aucun rgba, tout sous `.p27`, aucune couleur « menthe » (D3) ;
 * - images : chaque fichier référencé existe, chaque `<img>` porte largeur et hauteur (CLS = 0).
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { REFONTE } from "@/lib/refonte/pages";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../tests/unit/refonte/outils/garde-valeurs";
import { lienResolu } from "../../../../../tests/unit/refonte/outils/liens";

const equipe = vi.hoisted(() => ({ fiches: [] as unknown[] }));
vi.mock("@/lib/equipe/carte-source", () => ({ lireEquipeAccueil: async () => equipe.fiches }));
// composant serveur asynchrone (lecture des articles en base) : remplacé par un nœud synchrone pour le rendu statique
vi.mock("@/components/home/DerniersArticlesBlog", () => ({
  DerniersArticlesBlog: () => null,
}));

const RACINE = resolve(__dirname, "../../../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const DOSSIER = "src/app/[locale]/_v2027";

async function rendu(): Promise<string> {
  const { CorpsAccueil2027 } = await import("../Corps");
  return renderToStaticMarkup(await CorpsAccueil2027());
}
/**
 * La carte de référence reste CONTRÔLÉE comme le reste de la page (depuis le 22/12/2026 elle s'affiche toujours sur
 * l'accueil : sans fiche, villes et régions, siège nommé). Seules deux exceptions, étroites et justifiées, existent.
 */
const FIGURE_CARTE = /<figure[^>]*data-carte-france-unique[\s\S]*?<\/figure>/g;
/**
 * Exception 1 (formes interdites) : le libellé du siège dans la légende de la carte, demandé nommé par le dirigeant
 * (charte, B11 bis : « le siège (Grenoble) reste visible et nommé »). Rien d'autre n'est retiré : le reste du texte
 * de la carte, et le même mot partout ailleurs dans la page, passent par la garde.
 */
const LIBELLE_SIEGE = "Siège · Grenoble";
const sansLibelleSiege = (html: string) =>
  html.replace(FIGURE_CARTE, (figure) => figure.split(LIBELLE_SIEGE).join("Siège"));
/**
 * Exception 2 (styles en ligne) : dans la carte seulement, la POSITION d'un élément posé sur le dessin, qui ne peut
 * pas vivre dans une feuille (une valeur par ville). Forme exacte exigée, élément par élément :
 *  - nom d'une ville ou point d'une personne (`.cfu-fixe`, `.pt`) : `left` et `top` en pourcentage ;
 *  - repère d'une région (`g.cfu-rep`) : centre de sa contre-échelle, en unités du tracé.
 */
const POSITIONS_CARTE: ReadonlyArray<{ balise: RegExp; style: RegExp }> = [
  {
    balise: /^<(?:span|div)\b[^>]*\bclass="(?:cfu-fixe|pt)(?: [^"]*)?"/,
    style: /^left:\d+(?:\.\d+)?%;top:\d+(?:\.\d+)?%$/,
  },
  {
    balise: /^<g\b[^>]*\bclass="cfu-rep"/,
    style: /^transform-origin:\d+(?:\.\d+)?px \d+(?:\.\d+)?px$/,
  },
];
/** Texte visible : un saut de ligne aux limites de blocs, une espace pour les balises en ligne. */
const texteVisible = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(
      /<\/?(?:a|b|i|em|strong|span|small|time|sup|source|svg|use|path|circle|rect|g)\b[^>]*>/g,
      " ",
    )
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;|[\u00a0\u202f]/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    // « & » en dernier : « &amp;quot; » reste le texte « &quot; », il n'est pas décodé deux fois.
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n");
/** Le prix écrit en dur est interdit dans les SOURCES ; rendu, il vient de pricing.ts et doit être là. */
const sansPrixRendu = (l: string[]) => l.filter((x) => !x.startsWith("prix en chiffres"));

describe("accueil v2027 : valeurs interdites", () => {
  it("contenu-2027.ts, Corps.tsx et jsonld-2027.ts : aucune forme interdite", async () => {
    const { FAQ, DESCRIPTION_META, TITRE } = await import("../contenu-2027");
    const sources = [
      sansCommentaires(lire(`${DOSSIER}/Corps.tsx`)),
      sansCommentaires(lire(`${DOSSIER}/contenu-2027.ts`)),
      sansCommentaires(lire(`${DOSSIER}/jsonld-2027.ts`)),
      sansCommentaires(lire(`${DOSSIER}/visuels/Sprite.tsx`)),
    ].join("\n");
    expect(trouverInterdits(sources)).toEqual([]);
    // textes résolus (jetons remplacés) : tout sauf le prix, qui vient de pricing.ts
    expect(
      sansPrixRendu(trouverInterdits(textesDe({ FAQ, DESCRIPTION_META, TITRE }).join("\n"))),
    ).toEqual([]);
  });

  it("le HTML rendu : aucune forme interdite", async () => {
    const html = await rendu();
    expect(sansPrixRendu(trouverInterdits(texteVisible(sansLibelleSiege(html))))).toEqual([]);
  });

  it("la carte de référence est contrôlée elle aussi : seule exception, le libellé du siège, une fois", async () => {
    const html = await rendu();
    const figures = html.match(FIGURE_CARTE) ?? [];
    expect(figures).toHaveLength(1);
    const carte = figures[0]!;
    // La carte a bien du texte soumis à la garde (villes, régions, outre-mer).
    expect(texteVisible(carte)).toContain("Villes où nous intervenons");
    expect(carte.split(LIBELLE_SIEGE)).toHaveLength(2);
    // Sans l'exception, la garde voit le siège : elle regarde donc bien dans la carte.
    expect(trouverInterdits(texteVisible(carte))).toEqual(["Grenoble"]);
    expect(trouverInterdits(texteVisible(sansLibelleSiege(carte)))).toEqual([]);
    // Hors de la carte, le mot reste interdit : l'exception ne s'étend pas à la page.
    expect(html.replace(FIGURE_CARTE, " ")).not.toContain("Grenoble");
  });

  it("le prix, le seuil et le délai viennent des sources (rien de retapé)", async () => {
    const src = sansCommentaires(lire(`${DOSSIER}/Corps.tsx`) + lire(`${DOSSIER}/contenu-2027.ts`));
    expect(src).not.toMatch(/1(?:[\s\u00a0\u202f]|&nbsp;|\{"\\u202f"\})?490/);
    expect(src).not.toMatch(/10(?:[\s\u00a0\u202f]|&nbsp;|\{"\\u202f"\})?000/);
    expect(src).not.toMatch(/10(?:\u00a0|&nbsp;|\s)jours ouvrés/);
    const { formatTierPrice, JOURNEE_IA_TIER } = await import("@/content/pricing");
    const html = await rendu();
    // Espace fine insécable dans le nombre, espace insécable avant « € » : le montant ne se coupe jamais.
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(" €", "\u00a0€");
    expect(prix).toMatch(/^\d\u202f\d{3}\u00a0€ HT$/);
    expect(html).toContain(prix);
    expect(html.replace(/<script[\s\S]*?<\/script>/g, " ")).not.toMatch(/\d €/);
  });

  it("aucune couleur « menthe » (D3), ni dans le code ni dans la feuille", () => {
    for (const f of [
      `${DOSSIER}/Corps.tsx`,
      `${DOSSIER}/contenu-2027.ts`,
      "public/refonte/pages/accueil.css",
    ]) {
      expect(lire(f), f).not.toMatch(/menthe/i);
    }
  });

  it("le bloc Bras droit IA est haut dans la page (3e bande, avant la Journée IA), texte de la source unique", async () => {
    const html = await rendu();
    const hero = html.indexOf('aria-labelledby="hero-heading"');
    const offre = html.indexOf('id="offre"');
    const bloc = html.indexOf('id="bras-droit"');
    const suivante = html.indexOf('id="journee"');
    expect(hero).toBeGreaterThan(-1);
    expect(bloc).toBeGreaterThan(offre);
    expect(offre).toBeGreaterThan(hero);
    expect(suivante).toBeGreaterThan(bloc);
    expect(html.slice(hero, bloc).match(/<section/g)?.length).toBe(2);
    expect(html.match(/id="bras-droit"/g)).toHaveLength(1);
    const t = texteVisible(html.slice(bloc, suivante)).replace(/\s+/g, " ");
    expect(t).toContain("Le Bras droit IA, votre assistant intelligent");
    expect(t).toContain(
      "Mis à votre disposition dès la fin de votre Journée IA, pour vous faire gagner des heures chaque semaine",
    );
    expect(t).toContain("Objectif : plus de productivité, plus de rentabilité");
    const { INTERDITS_BRAS_DROIT_IA } = await import("@/content/bras-droit-ia");
    for (const re of INTERDITS_BRAS_DROIT_IA) expect(t, String(re)).not.toMatch(re);
  });

  it("le Bras droit IA n'est ni dans l'ItemList des prestations ni décrit par des fonctions", async () => {
    const { PRESTATIONS } = await import("../contenu-2027");
    expect(JSON.stringify(PRESTATIONS)).not.toMatch(/bras droit/i);
  });
});

describe("accueil v2027 : structure et SEO", () => {
  it("un seul H1, qui porte le mot-clé de la fiche (« l’IA au travail »)", async () => {
    const html = await rendu();
    const h1 = [...html.matchAll(/<h1[\s>][\s\S]*?<\/h1>/g)];
    expect(h1).toHaveLength(1);
    expect(texteVisible(h1[0]?.[0] ?? "")).toMatch(/l’IA\s+au travail/);
  });

  it("premier écran : le H1 commence par le gain (rentabilité, charges), quatre gains sans chiffre, un seul bouton d'appel", async () => {
    const html = await rendu();
    const hero = html.slice(
      html.indexOf('aria-labelledby="hero-heading"'),
      html.indexOf('id="offre"'),
    );
    const h1 = texteVisible(/<h1[\s>][\s\S]*?<\/h1>/.exec(hero)?.[0] ?? "").replace(/\s+/g, " ");
    expect(h1).toMatch(/Plus de rentabilité ?, moins de charges\./);
    expect(h1.indexOf("rentabilité")).toBeLessThan(h1.indexOf("IA"));
    const gains = [...hero.matchAll(/<li class="hg[^"]*"[\s\S]*?<\/li>/g)].map((m) =>
      texteVisible(m[0]),
    );
    expect(gains).toHaveLength(4);
    for (const g of gains) expect(g, g).not.toMatch(/\d/);
    expect(hero.match(/class="btn-p /g)).toHaveLength(1);
    expect(hero).toContain('href="/fr/journee-ia"');
  });

  it("accroche du 22/12 : surtitre, titre et ligne suivante mot pour mot, sans l'ancienne accroche", async () => {
    const html = await rendu();
    const hero = html.slice(
      html.indexOf('aria-labelledby="hero-heading"'),
      html.indexOf('id="offre"'),
    );
    // texte tel qu'il se lit : balises retirées sans rien insérer, espaces insécables ramenées à l'espace
    const lu = (bloc: string) =>
      bloc
        .replace(/<svg[\s\S]*?<\/svg>|<!--[\s\S]*?-->/g, "")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;|[\u00a0\u202f]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    const surtitre = /<p class="hx-sur">[\s\S]*?<\/p>/.exec(hero)?.[0] ?? "";
    const h1 = /<h1[^>]*\bid="hero-heading"[^>]*>[\s\S]*?<\/h1>/.exec(hero)?.[0] ?? "";
    const gain =
      /<span class="hx-gain">[\s\S]*<\/span>(?= <span class="hx-moyen">)/.exec(h1)?.[0] ?? "";
    const moyen = /<span class="hx-moyen">[\s\S]*?<\/span>/.exec(h1)?.[0] ?? "";
    expect(lu(surtitre)).toBe("Entreprises · associations · collectivités · administrations");
    expect(lu(gain)).toBe("Plus de rentabilité, moins de charges.");
    expect(lu(moyen)).toBe("Mettez l’IA au travail dans votre entreprise.");
    expect(lu(h1)).toBe(
      "Plus de rentabilité, moins de charges. Mettez l’IA au travail dans votre entreprise.",
    );
    // le surtitre précède le titre, et il n'y en a qu'un
    expect(hero.indexOf('class="hx-sur"')).toBeGreaterThan(-1);
    expect(hero.indexOf('class="hx-sur"')).toBeLessThan(hero.indexOf("<h1"));
    expect(html.match(/class="hx-sur"/g)).toHaveLength(1);
    // l'ancienne accroche a disparu de toute la page
    expect(lu(html)).not.toMatch(/Nous,\s*si\s*\./);
    expect(lu(html)).not.toContain("Vous ne savez plus par où commencer");
  });

  it("surtitre : deux groupes insécables de deux mots, style par jetons seulement, toujours au-dessus du titre", () => {
    const corps = lire(`${DOSSIER}/Corps.tsx`);
    expect(corps.match(/className="hx-sur-l"/g)).toHaveLength(2);
    const css = lire("public/refonte/pages/accueil.css");
    const regles = [...css.matchAll(/\.p27 \.hx-sur[^{]*\{[^}]*\}/g)].map((m) => m[0]);
    expect(regles.length).toBeGreaterThan(4);
    const tout = regles.join("\n");
    expect(tout).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    expect(tout).toContain("color:var(--color-fg)");
    expect(tout).toContain("background:var(--color-terracotta)");
    expect(tout).toMatch(/\.p27 \.hx-sur\{order:0;/);
    expect(tout).toMatch(/\.p27 \.hx-sur-l\{display:block;white-space:nowrap\}/);
    // jamais plus petit que 1rem, jamais plus gros que la ligne « Mettez l’IA au travail dans votre entreprise. »
    expect(tout).toMatch(/font:800 1rem\/1\.3 var\(--font-sans\)/);
    expect(tout).toContain("font-size:clamp(1.125rem,.9rem + .5vw,1.3125rem)");
    // l'ancienne pastille du héros n'est plus stylée
    expect(css).not.toMatch(/\.p27 \.hx \.chip/);
  });

  it("les cinq offres sont dans la grille bento, la Journée IA en tête, « offre phare », sans prix sur la tuile", async () => {
    const html = await rendu();
    const bento = html.slice(html.indexOf('class="bento"'), html.indexOf('id="bras-droit"'));
    expect(bento.match(/<li class="pc/g)).toHaveLength(5);
    expect(bento.indexOf("pc ved")).toBeLessThan(bento.indexOf("pc pc-audit"));
    expect(bento).toContain('<span class="pc-tag">Notre offre phare</span>');
    const { formatTierPrice, JOURNEE_IA_TIER } = await import("@/content/pricing");
    expect(bento).not.toContain(formatTierPrice(JOURNEE_IA_TIER, "fr").replace(" €", "\u00a0€"));
    expect(bento).not.toContain("pc-prix");
    expect(texteVisible(bento)).not.toMatch(/€/);
  });

  it("décision du 24/12 : la Journée IA est l'offre phare, plus un passage obligé ; le premier pas est l'échange gratuit", async () => {
    const html = await rendu();
    const lu = (bloc: string) => texteVisible(bloc).replace(/\s+/g, " ").trim();
    // l'étiquette du premier écran : « Notre offre phare », « La Journée IA », la flèche, aucun montant
    const etiquette = /<a class="hx-prix"[\s\S]*?<\/a>/.exec(html)?.[0] ?? "";
    expect(lu(etiquette)).toBe("Notre offre phare La Journée IA");
    expect(etiquette).toContain('href="/fr/journee-ia"');
    expect(etiquette).toContain('<use href="#i-arrow"');
    expect(etiquette).not.toContain("hx-prix-n");
    expect(etiquette).not.toMatch(/\d|€/);
    // la grande tuile
    const tuile = /<li class="pc ved"[\s\S]*?<\/li>/.exec(html)?.[0] ?? "";
    expect(lu(tuile)).toContain("Notre offre phare");
    expect(tuile).not.toContain("pc-prix");
    expect(lu(tuile)).not.toMatch(/€/);
    // ni l'étiquette ni la tuile ne disent « Pour commencer » ; la page ne dit plus « point de départ »
    expect(lu(etiquette)).not.toMatch(/pour commencer/i);
    expect(lu(tuile)).not.toMatch(/pour commencer/i);
    expect(html).not.toContain("Pour commencer</span>");
    expect(lu(html)).not.toMatch(/point de départ/i);
    // sous le titre des offres : on peut commencer par une autre offre
    const ecran = html.slice(html.indexOf('id="offre"'), html.indexOf('class="bento"'));
    expect(lu(ecran)).toContain(
      "Chaque offre se prend seule, ou avec les autres. Vous pouvez aussi commencer directement par un audit, une formation ou une automatisation.",
    );
    // accord du 28/12 : le parcours est celui de La Journée IA, les autres offres se prennent seules
    const visible = lu(html).replace(/[\u202f\u00a0]/g, " ");
    expect(visible).toContain("Après La Journée IA : seul ou avec nous");
    expect(visible).toContain("sur devis ; chaque offre se prend aussi seule");
    expect(visible).toContain(
      "Lors d’un premier échange, gratuit et sans engagement, nous voyons avec vous par quelle tâche commencer et si cela vaut la peine.",
    );
    expect(visible).not.toContain("Après le rapport :");
    expect(visible).not.toContain("La Journée IA mesure d’abord");
    // la FAQ et la description : textes validés
    const { FAQ, DESCRIPTION_META, resoudre } = await import("../contenu-2027");
    const plat = (t: string) => t.replace(/[\u202f\u00a0]/g, " ");
    expect(plat(resoudre(DESCRIPTION_META))).toContain("Notre offre phare, la Journée IA : ");
    expect(plat(resoudre(DESCRIPTION_META))).not.toMatch(/pour commencer/i);
    const reponse = (q: string) => plat(FAQ.find((x) => plat(x.q) === q)?.r ?? "");
    expect(reponse("Que fait Axion-IA.com, au-delà de la Journée IA ?")).toMatch(
      /^Axion-IA\.com propose la Journée IA, son offre phare, l’audit IA approfondi \(sur devis, après un échange\)/,
    );
    const premiere = reponse("Quelle offre pour commencer avec Axion-IA.com ?");
    expect(
      premiere.startsWith(
        "Le premier pas est un échange gratuit, en visio ou par téléphone. Ensuite vous choisissez : la Journée IA, notre offre phare, ou directement un audit, une formation ou une automatisation. La Journée IA : un audit de vos tâches le matin, dans vos locaux, puis la formation de vos équipes l’après-midi, jusqu’à 15 personnes. Vous recevez ensuite un rapport chiffré, en heures et en euros. Elle coûte ",
      ),
    ).toBe(true);
    expect(premiere).toMatch(/remboursée intégralement, sous conditions/);
    // le prix reste dans le bloc « Une journée dans votre entreprise », dans la FAQ et dans la description
    const { formatTierPrice, JOURNEE_IA_TIER } = await import("@/content/pricing");
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(" €", "\u00a0€");
    const journee = html.slice(html.indexOf('id="journee"'));
    expect(journee).toContain(prix);
    expect(resoudre(DESCRIPTION_META)).toContain(prix);
    expect(premiere).toContain(plat(prix));
  });

  it("règle du dirigeant : cinq offres, dans l'ordre ; ni coaching ni sites web présentés comme une offre", async () => {
    const html = await rendu();
    const ecran = html.slice(html.indexOf('id="offre"'), html.indexOf('id="bras-droit"'));
    const titres = [...ecran.matchAll(/<h3 class="pc-t">([\s\S]*?)<\/h3>/g)].map((m) =>
      texteVisible(m[1] ?? "")
        .replace(/\s+/g, " ")
        .trim(),
    );
    expect(titres).toEqual([
      "La Journée IA",
      "Audit IA approfondi",
      "Formations IA pour vos équipes",
      "Automatisations",
      "Mise en place de l’IA",
    ]);
    const liens = [...ecran.matchAll(/<h3 class="pc-t"><a href="([^"]+)"/g)].map((m) => m[1]);
    expect(liens).toEqual([
      "/fr/journee-ia",
      "/fr/audit",
      "/fr/formations",
      "/fr/implementation/par-fonction",
      "/fr/implementation",
    ]);
    // le bloc des offres : ni le mot, ni le lien, ni la carte
    const t = texteVisible(ecran);
    expect(t).not.toMatch(/coaching/i);
    expect(t).not.toMatch(/sites? web/i);
    expect(ecran).not.toMatch(/href="\/fr\/(?:un-a-un|sites-web-augmentes)/);
    expect(ecran).not.toMatch(/pc-coaching-ia|pc-sites-web-ia/);
    // deux cartes ne montrent jamais la même image
    const images = [...ecran.matchAll(/<img class="pc-img" src="([^"]+)"/g)].map((m) => m[1]);
    expect(images).toHaveLength(5);
    expect(new Set(images).size).toBe(5);
    // chaque carte a son propre visuel : aucune n'emprunte celui d'une autre offre
    const DOSSIER_VISUELS = "/refonte/pages/accueil/visuels/dir-a";
    expect(images).toEqual(
      ["journee-ia", "audit", "formations", "automatisations", "mise-en-place-ia"].map(
        (n) => `${DOSSIER_VISUELS}/carte-${n}.svg`,
      ),
    );
    for (const i of images) {
      expect(existsSync(resolve(RACINE, "public", (i ?? "").slice(1))), i).toBe(true);
    }
    // les deux autres endroits de la page qui nomment les offres : « Avec nous » et « En bref »
    const pastilles = /<ul class="prest pastilles">([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? "";
    expect([...pastilles.matchAll(/<li>([^<]*)<\/li>/g)].map((m) => m[1])).toEqual([
      "Audit IA approfondi",
      "Formations IA",
      "Automatisations",
      "Mise en place de l’IA",
    ]);
    const bref = texteVisible(/<p[^>]*data-en-bref[^>]*>[\s\S]*?<\/p>/.exec(html)?.[0] ?? "")
      .replace(/\s+/g, " ")
      .trim();
    expect(bref).toContain(
      "Audit IA approfondi, formations, automatisations et mise en place de l’IA ; la Journée IA est notre offre phare :",
    );
    expect(bref).toMatch(/, dans vos locaux\. Le premier pas : un échange gratuit\.$/);
    expect(bref).not.toMatch(/coaching|sites? web/i);
  });

  it("l'audit IA approfondi est une offre à part : sa carte, son lien, le gain puis « sur devis, après un échange »", async () => {
    const html = await rendu();
    const bento = html.slice(html.indexOf('class="bento"'), html.indexOf('id="bras-droit"'));
    const cartes = [...bento.matchAll(/<li class="pc[\s\S]*?<\/li>/g)].map((m) => m[0]);
    const audit = cartes.filter((c) => c.includes('href="/fr/audit"'));
    expect(audit).toHaveLength(1);
    expect(audit[0]).toContain('class="pc pc-audit"');
    const t = texteVisible(audit[0] ?? "").replace(/\s+/g, " ");
    expect(t).toContain("Audit IA approfondi");
    // le gain d'abord, puis la ligne de prix
    const gain = t.indexOf("gagne de la marge et du temps");
    const devis = t.indexOf("Sur devis, après un échange");
    expect(gain).toBeGreaterThan(-1);
    expect(devis).toBeGreaterThan(gain);
    // ni montant, ni durée, ni nombre de pages, ni délai : aucun chiffre dans la carte
    expect(t).not.toMatch(/\d|€|jours?\b|heures?\b|semaines?\b|pages?\b|rapport/i);
    // l'audit n'est pas la Journée IA ; remboursement et déduction ne concernent que la Journée IA
    expect(t).not.toMatch(/journée|rembours|dédu/i);
    for (const c of cartes.filter((x) => !x.includes('href="/fr/journee-ia"'))) {
      expect(texteVisible(c)).not.toMatch(/rembours|dédu/i);
    }
  });

  it("chaque offre de l'écran se lit comme vendue seule : un lien propre par carte, aucun renvoi à une autre offre", async () => {
    const html = await rendu();
    const ecran = html.slice(html.indexOf('id="offre"'), html.indexOf('id="bras-droit"'));
    expect(texteVisible(ecran)).toContain("Chaque offre se prend seule");
    const cartes = [...ecran.matchAll(/<li class="pc[\s\S]*?<\/li>/g)].map((m) => m[0]);
    const liens = cartes.map((c) => /<a [^>]*href="([^"]+)"/.exec(c)?.[1]);
    expect(new Set(liens).size).toBe(cartes.length);
    for (const c of cartes) {
      const t = texteVisible(c);
      // aucune carte ne présente son offre comme la suite d'une autre
      expect(t, t).not.toMatch(
        /\b(?:après|à la suite de|en complément de|inclus dans) la Journée/i,
      );
      if (!c.includes('href="/fr/journee-ia"')) expect(t, t).not.toMatch(/Journée IA/);
    }
    // mots écartés par le positionnement du 22/12 sur cet écran
    const t = texteVisible(ecran);
    expect(t).not.toMatch(/\bETI\b|grands groupes|AI Act|Diagnostic IA|garanti|\boffert/i);
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("dix H2 dans le HTML initial (FICHE-SEO N9 + le bloc Bras droit IA)", async () => {
    const html = await rendu();
    expect((html.match(/<h2[\s>]/g) ?? []).length).toBe(10);
  });

  it("title, description et nom de page : ceux de la FICHE-SEO v4, description ≤ 160", async () => {
    const { TITRE, NOM_PAGE, DESCRIPTION_META, resoudre } = await import("../contenu-2027");
    expect(TITRE).toBe("IA en entreprise\u202f: plus de rentabilité · Axion-IA.com");
    expect(NOM_PAGE).toBe("Plus de rentabilité, moins de charges");
    const d = resoudre(DESCRIPTION_META);
    expect(d.length).toBeGreaterThanOrEqual(110);
    expect(d.length).toBeLessThanOrEqual(160);
  });

  it("la FAQ visible est le FAQPage : mêmes questions, mêmes réponses", async () => {
    const { jsonLdAccueil2027 } = await import("../jsonld-2027");
    const { FAQ, texteBrut } = await import("../contenu-2027");
    const html = await rendu();
    const graphe = jsonLdAccueil2027() as unknown as Array<Record<string, unknown>>;
    const faq = graphe.find((n) => n["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faq.mainEntity).toHaveLength(FAQ.length);
    const visible = texteVisible(html);
    for (const [i, q] of faq.mainEntity.entries()) {
      expect(visible).toContain(q.name.replace(/[\u202f\u00a0]/g, " "));
      expect(q.acceptedAnswer.text).toBe(texteBrut(FAQ[i]?.r ?? ""));
      // la réponse visible = la réponse du JSON-LD (les liens ajoutent des espaces autour de leur texte)
      const plat = (t: string) => t.replace(/[\u202f\u00a0\s]+/g, "").replace(/[()]/g, "");
      expect(plat(visible)).toContain(plat(q.acceptedAnswer.text));
    }
  });

  it("JSON-LD : WebPage, Service, ItemList des cinq offres, FAQPage ; jamais Organization ni WebSite", async () => {
    const { jsonLdAccueil2027 } = await import("../jsonld-2027");
    const types = (jsonLdAccueil2027() as unknown as Array<Record<string, unknown>>).map(
      (n) => n["@type"],
    );
    expect(types).toEqual(expect.arrayContaining(["WebPage", "Service", "ItemList", "FAQPage"]));
    expect(types).not.toContain("Organization");
    expect(types).not.toContain("WebSite");
    const liste = (jsonLdAccueil2027() as unknown as Array<Record<string, unknown>>).find(
      (n) => n["@type"] === "ItemList",
    ) as { itemListElement: unknown[] };
    expect(liste.itemListElement).toHaveLength(5);
    // chaque nœud a un @type (aucun graphe imbriqué, aucun nœud sans type)
    expect(
      (jsonLdAccueil2027() as unknown as Array<Record<string, unknown>>).every(
        (n) => typeof n["@type"] === "string" && !("@graph" in n),
      ),
    ).toBe(true);
  });

  it('le corps porte le marqueur data-refonte="2027" et la clé « accueil »', async () => {
    const html = await rendu();
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="accueil"');
    expect(html).toContain("/refonte/pages/accueil.css");
    expect(html).toContain("/refonte/socle-2027.css");
  });
});

describe("accueil v2027 : liens finaux", () => {
  it("chaque lien interne est une page sur disque ou une redirection de next.config.ts", async () => {
    const html = await rendu();
    const hrefs = [
      ...new Set([...html.matchAll(/<a [^>]*href="([^"#][^"]*)"/g)].map((m) => m[1] ?? "")),
    ];
    const internes = hrefs.filter((h) => h.startsWith("/fr"));
    expect(internes.length).toBeGreaterThan(30);
    const manquants = internes.filter((h) => !lienResolu(h.replace(/^\/fr/, "")));
    expect(manquants).toEqual([]);
    // les liens externes : un seul (EUR-Lex), en nouvel onglet avec rel
    const externes = hrefs.filter((h) => /^https?:/.test(h));
    expect(externes).toEqual(["https://eur-lex.europa.eu/eli/reg/2026/1744/oj"]);
  });

  it("les derniers articles du blog restent liés depuis l'accueil (composant existant, Search Console 28/11)", () => {
    const src = sansCommentaires(lire(`${DOSSIER}/Corps.tsx`));
    expect(src).toContain("<DerniersArticlesBlog");
  });

  it("les liens vers les prestations de l'ItemList sont dans le corps", async () => {
    const html = await rendu();
    const { PRESTATIONS } = await import("../contenu-2027");
    // Cinq offres, les mêmes que les cartes : le coaching et les sites web ne sont plus présentés comme une offre.
    expect(PRESTATIONS.map((p) => p.href)).toEqual([
      "/journee-ia",
      "/audit",
      "/formations",
      "/implementation/par-fonction",
      "/implementation",
    ]);
    for (const p of PRESTATIONS) expect(html).toContain(`href="/fr${p.href}"`);
    for (const h of ["/un-a-un", "/sites-web-augmentes"])
      expect(html).not.toContain(`href="/fr${h}"`);
    // ni la FAQ ni la description ne citent une offre que la page ne montre plus
    const { FAQ, DESCRIPTION_META } = await import("../contenu-2027");
    for (const texte of [DESCRIPTION_META, ...FAQ.map((x) => x.r)])
      expect(texte).not.toMatch(/coaching|sites? web/i);
  });

  it("une seule adresse d'appel (/fr/appel), sans ?depuis= ; événement Plausible posé (H10)", async () => {
    const html = await rendu();
    expect(html).not.toMatch(/\/appel\?depuis=/);
    expect(html).toMatch(/plausible-event-name=Appel\+clic plausible-event-depuis=accueil-hero/);
    expect(html).toMatch(/plausible-event-depuis=accueil-final/);
  });
});

describe("accueil v2027 : interrupteur", () => {
  it("la clé accueil vaut « nouvelle » (groupe 1 allumé : le public voit la nouvelle version)", () => {
    expect(REFONTE.pages.accueil).toBe("nouvelle");
  });

  it('page.tsx choisit par pageNouvelle("accueil"…) et n\'importe _v2027 que dynamiquement', () => {
    const src = sansCommentaires(lire("src/app/[locale]/page.tsx"));
    expect(src).toContain('pageNouvelle("accueil"');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
  });
});

describe("accueil v2027 : feuille et images", () => {
  const css = () => lire("public/refonte/pages/accueil.css");

  it("aucun hex, aucun rgba ; toutes les règles de premier niveau sous .p27 ou @keyframes a27-*", () => {
    const c = css().replace(/\/\*[\s\S]*?\*\//g, "");
    expect(c).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(c).not.toMatch(/rgba?\(/);
    // sélecteurs du PREMIER niveau (profondeur 0) ; à l'intérieur d'un @media/@supports, les règles sont aussi lues
    const hors: string[] = [];
    const lire = (src: string) => {
      let i = 0;
      while (i < src.length) {
        const o = src.indexOf("{", i);
        if (o < 0) break;
        const pre = src.slice(i, o).trim();
        let d = 1;
        let k = o + 1;
        while (k < src.length && d > 0) {
          if (src[k] === "{") d++;
          else if (src[k] === "}") d--;
          k++;
        }
        const corps = src.slice(o + 1, k - 1);
        if (/^@(?:media|supports)/.test(pre)) lire(corps);
        else if (/^@keyframes/.test(pre)) {
          if (!/^@keyframes a27-/.test(pre)) hors.push(pre);
        } else if (pre.split(/,(?![^(]*\))/).some((s) => !/^\.p27\b/.test(s.trim())))
          hors.push(pre.slice(0, 80));
        i = k;
      }
    };
    lire(c);
    expect(hors).toEqual([]);
  });

  it("keyframes préfixés a27- (aucune collision avec l'ancien site)", () => {
    const noms = [...css().matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
    expect(noms.length).toBeGreaterThan(0);
    for (const n of noms) expect(n).toMatch(/^a27-/);
  });

  it("chaque image référencée existe sur disque", async () => {
    const html = await rendu();
    const refs = [
      ...html.matchAll(/(\/refonte\/pages\/accueil\/[\w./-]+\.(?:svg|webp|png|jpg|avif))/g),
    ].map((m) => m[1] ?? "");
    expect(refs.length).toBeGreaterThan(10);
    for (const r of new Set(refs)) {
      expect(existsSync(resolve(RACINE, "public", r.slice(1))), r).toBe(true);
    }
  });

  it("chaque <img> porte width et height (CLS = 0) et un alt", async () => {
    const html = await rendu();
    const imgs = html.match(/<img\b[^>]*>/g) ?? [];
    expect(imgs.length).toBeGreaterThan(10);
    for (const i of imgs) {
      expect(i, i).toMatch(/\swidth="\d+"/);
      expect(i, i).toMatch(/\sheight="\d+"/);
      expect(i, i).toMatch(/\salt="/);
    }
  });

  it("sans fiche (build stub) : la section France montre QUAND MÊME la carte de référence (villes, régions, siège)", async () => {
    const html = await rendu();
    expect(html).toContain('class="in fr-grid"');
    expect(html).not.toContain("sans-carte");
    const carte = html.match(/<figure[^>]*data-carte-france-unique[\s\S]*?<\/figure>/)?.[0] ?? "";
    expect(carte).toContain("data-carte-reference");
    expect(carte).toContain("data-cadre-carte");
    expect(carte).toContain("Grenoble");
    // Des repères de villes, et les régions en liens : jamais un bloc vide.
    expect((carte.match(/data-repere=/g) ?? []).length).toBeGreaterThan(5);
    expect(carte).toContain('href="/fr/implantations/');
  });

  it("carte de l'accueil, avec ou sans fiche : ni listes ni pied de panneau (la page porte déjà « Les régions »)", async () => {
    const personne = {
      slug: "ana",
      nom: "Ana",
      departement: "38",
      ville: "Voiron",
      categorie: "apporteur",
      accord: "f",
      afficherSurCarte: true,
      estDirigeantPrincipal: false,
    };
    try {
      for (const fiches of [[], [personne]]) {
        equipe.fiches = fiches;
        const html = await rendu();
        const carte = (html.match(FIGURE_CARTE) ?? [])[0]!;
        expect(carte).toContain(fiches.length ? 'data-point="ana"' : "data-carte-reference");
        expect(carte).not.toContain('class="cfu-pied"');
        expect(carte).not.toMatch(/<figure[^>]*data-pied/);
        expect(html.match(/<ul[^>]*aria-label="Régions"/g)).toHaveLength(1);
      }
    } finally {
      equipe.fiches = [];
    }
    // La feuille de la page ne vise plus l'intérieur du composant pour cacher ses listes.
    expect(lire("public/refonte/pages/accueil.css")).not.toContain(
      '.carte-w ul[aria-label="Régions"]',
    );
  });

  it("aucun style en ligne autre que les variables de rang (--k, --col, --row) ; dans la carte, seules les positions sur le dessin", async () => {
    const html = await rendu();
    const carte = (html.match(FIGURE_CARTE) ?? [])[0]!;
    const debutCarte = html.indexOf(carte);
    const finCarte = debutCarte + carte.length;
    let positions = 0;
    for (const m of html.matchAll(/<[a-zA-Z][^<>]*?\sstyle="([^"]*)"/g)) {
      const style = m[1]!;
      const dansCarte = m.index >= debutCarte && m.index < finCarte;
      const position =
        dansCarte && POSITIONS_CARTE.some((p) => p.balise.test(m[0]) && p.style.test(style));
      if (position) positions += 1;
      else expect(style, m[0]).toMatch(/^(?:--(?:k|col|row):\d+;?)+$/);
    }
    // L'exception sert vraiment (sinon elle serait à retirer) et ne couvre rien hors de la carte.
    expect(positions).toBeGreaterThan(0);
    expect(html.match(/style="/g)).toHaveLength(
      [...html.matchAll(/<[a-zA-Z][^<>]*?\sstyle="/g)].length,
    );
  });

  it("onglets des 40 tâches : boutons radio NON contrôlés (defaultChecked), sinon le clic ne change rien après hydratation", () => {
    const src = sansCommentaires(lire(`${DOSSIER}/Corps.tsx`));
    for (const m of src.matchAll(/<input\b[^>]*>/g)) {
      expect(m[0], m[0]).not.toMatch(/(?<![A-Za-z])checked\b/);
    }
    expect(src).toContain("defaultChecked");
  });
});
