/**
 * 30/12/2026 — Les 8 gabarits 2027 étaient codés mais jamais affichés : seul leur JSON-LD était lu, la page
 * rendait le corps brut avec un `data-gabarit`. Cet essai rend la page d'article, gabarit par gabarit, et rougit
 * si les blocs ou la feuille sont de nouveau débranchés. Il couvre aussi l'aperçu des gabarits (mêmes exemples).
 */
import { analyserArticleCas, TYPE_CAS } from "@/server/content-gen/quality/controle-cas";
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} />
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; className?: string; children?: ReactNode }) => (
    <a href={p.href} className={p.className}>
      {p.children}
    </a>
  ),
}));

import { CorpsArticle2027, type PropsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { fusionnerJsonLd2027 } from "@/app/[locale]/blog/_v2027/jsonld-2027";
import { propsExempleArticle } from "@/app/[locale]/blog/apercu-gabarit/[gabarit]/exemple-article";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import { texteLisible } from "@/lib/seo/gabarits-articles-jsonld";
import { GABARITS_ARTICLE, type GabaritArticle } from "@/server/content-gen/blog/gabarits";

const ID = "https://axion-ia.com/fr/blog/exemple-gabarit#article";
const BLOG_POSTING = {
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  "@id": ID,
  headline: "Titre",
  citation: [{ "@type": "CreativeWork", url: "https://exemple.test/s", name: "Source" }],
  isBasedOn: [{ "@type": "CreativeWork", url: "https://exemple.test/s", name: "Source" }],
};

const rendre = (gabarit: GabaritArticle, plus: Partial<PropsArticle2027> = {}): string =>
  renderToStaticMarkup(
    <CorpsArticle2027
      {...propsExempleArticle(gabarit)}
      apercu={false}
      jsonLd={[BLOG_POSTING]}
      {...plus}
    />,
  );
const sansTetes = (h: string) => h.replace(/<(style|script)\b[\s\S]*?<\/\1>/g, "");
const article = (h: string) => /<article[\s\S]*<\/article>/.exec(sansTetes(h))?.[0] ?? "";
const mots = (h: string) =>
  texteLisible(
    h.replace(/<\/?(?:summary|small|dt|dd|figcaption|caption|details|span|b|a)\b[^>]*>/g, " "),
  ).replace(/\s+/g, " ");
const compter = (h: string, m: RegExp | string) => h.split(m).length - 1;
const graphe = (h: string): Array<Record<string, unknown>> =>
  [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const j = JSON.parse(m[1] ?? "{}") as Record<string, unknown>;
      return (j["@graph"] as Array<Record<string, unknown>>) ?? [j];
    },
  );

/** Morceaux de texte du corps d'entrée : chacun doit se retrouver à l'écran. */
const morceaux = (html: string) =>
  html
    .split(/<[^>]+>/)
    .map((t) => texteLisible(t))
    .filter((t) => t.length > 1);

const DISTINCTIF: Record<GabaritArticle, ReadonlyArray<string>> = {
  analyse: ['class="g-trio"', 'class="a-cit bl-cit"'],
  guide: ['<ol class="g-et">', 'id="etape-3"', '<section class="a-ver"'],
  comparatif: ['class="cmp-duel"', 'class="cmp-tab"', "cellule cellule--partiel"],
  selection: ["<small>1 sur 4</small>", 'class="g-synthese"'],
  cas: ['class="g-ctx"', 'class="g-frise"', 'class="g-coches"'],
  definition: ['class="g-def"', 'class="g-conf"', 'class="g-lies"'],
  faq: ['class="g-qs"', 'class="g-qn"', 'class="g-enc"'],
  chiffres: ['class="g-band"', 'class="g-big"', 'class="g-bars"', 'class="g-lire"'],
};

afterEach(() => vi.unstubAllEnvs());

describe.each(GABARITS_ARTICLE)("gabarit 2027 « %s » affiché", (gabarit) => {
  const { html: corps } = propsExempleArticle(gabarit);
  const h = rendre(gabarit);
  const a = article(h);

  it("sa feuille est écrite, une seule fois, et porte ses blocs", () => {
    const chemin = `/refonte/pages/blog-gabarit-${gabarit}.css`;
    expect(compter(h, `data-feuille="${chemin}"`)).toBe(1);
    expect(compter(h, 'data-feuille="/refonte/pages/partenaires.css"')).toBe(1);
    const css = readFileSync(`public${chemin}`, "utf8");
    // Sous `.p27 .bgp .bl-prose` : plus fort que le corps par défaut de blog.css, sinon rien ne se voit.
    for (const l of css.split("\n").filter((x) => /^\s*\.[a-z]/.test(x)))
      expect(l.trim()).toMatch(/^\.p27 \.bgp \.bl-prose /);
  });

  it("ses blocs distinctifs sont dans l'article", () => {
    for (const b of DISTINCTIF[gabarit]) expect(a).toContain(b);
  });

  it("tout le texte du corps est là, sans doublon", () => {
    const vu = mots(a);
    const tous = morceaux(corps);
    for (const t of tous) expect(vu, t).toContain(t);
    // Un titre de section n'apparaît qu'au sommaire et à sa place.
    for (const m of corps.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)) {
      const titre = texteLisible(m[1] ?? "");
      const dansCorps = mots(a.replace(/<nav class="a-som"[\s\S]*?<\/nav>/, ""));
      expect(compter(dansCorps, titre), titre).toBeLessThanOrEqual(1);
    }
  });

  it("chaque ancre interne mène à un élément unique", () => {
    const ids = [...sansTetes(h).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of a.matchAll(/href="#([^"]+)"/g)) expect(ids).toContain(m[1]);
    const etat = /<nav class="a-som"/.test(a);
    expect(etat).toBe(true);
  });

  it("un seul BlogPosting, un seul BreadcrumbList, un seul FAQPage au plus", () => {
    const types = graphe(h).map((n) => n["@type"]);
    expect(types.filter((t) => t === "BlogPosting")).toHaveLength(1);
    expect(types.filter((t) => t === "BreadcrumbList")).toHaveLength(1);
    expect(types.filter((t) => t === "FAQPage").length).toBeLessThanOrEqual(1);
  });

  // Repris de l'ancien `gabarits-gardiens-structure.spec.tsx`, retiré avec les anciens modèles.
  it("titres : un seul h1, en premier ; aucun niveau sauté, aucun titre vide", () => {
    const titres = [...a.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)];
    const niveaux = titres.map((m) => Number(m[1]));
    expect(niveaux[0]).toBe(1);
    expect(niveaux.filter((n) => n === 1)).toHaveLength(1);
    niveaux.slice(1).forEach((n, i) => expect(n - niveaux[i]!).toBeLessThanOrEqual(1));
    for (const m of titres) expect(texteLisible(m[2] ?? "")).not.toBe("");
  });

  it("chaque image a un texte alternatif", () => {
    const images = [...a.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    expect(images.length).toBeGreaterThan(0);
    for (const i of images) expect(i).toMatch(/\balt="[^"]+"/);
  });

  it("JSON-LD : aucun `@id` défini deux fois, ni note, ni avis, ni prix", () => {
    const noeuds = graphe(h);
    const ids = noeuds.map((n) => n["@id"]).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
    expect(JSON.stringify(noeuds)).not.toMatch(
      /"(?:aggregateRating|review|reviewRating|ratingValue|offers|price|priceCurrency)"/,
    );
  });

  it("aucun JSON-LD dans l'aperçu", () => {
    expect(rendre(gabarit, { apercu: true, jsonLd: [] })).not.toContain("application/ld+json");
  });

  it("corps qui ne correspond pas au gabarit : complet et lisible, jamais vide", () => {
    for (const html of [
      "<p>Texte seul, sans titre.</p>",
      '<h2 id="x">Un titre</h2><p>Du texte <a href="/fr/appel">avec un lien</a>.</p><p><img src="/i.png" alt="Schéma"></p>',
      '<h2>Sans ancre</h2><p>Un paragraphe.</p><div><h2 id="d">Titre dans un bloc</h2><p>Suite.</p></div>',
    ]) {
      const r = article(rendre(gabarit, { html, sommaire: [], releve: null, villeNom: null }));
      for (const t of morceaux(html)) expect(mots(r)).toContain(t);
      expect(compter(r, '<img src="/i.png"')).toBe(compter(html, "<img"));
      expect(compter(r, 'href="/fr/appel">avec un lien')).toBe(compter(html, "avec un lien"));
    }
  });
});

describe("contrat de `gabarits/types.ts`", () => {
  it("Cas et Chiffres complètent le BlogPosting de la page, sans rien lui retirer", () => {
    const cas = graphe(rendre("cas")).find((n) => n["@type"] === "BlogPosting");
    expect(cas).toMatchObject({
      headline: "Titre",
      contentLocation: { "@type": "Place", name: "Grenoble" },
    });
    const chiffres = graphe(rendre("chiffres")).find((n) => n["@type"] === "BlogPosting");
    expect(chiffres?.["citation"]).toHaveLength(2);
    expect(chiffres?.["isBasedOn"]).toEqual([
      BLOG_POSTING.isBasedOn[0],
      { "@id": "https://axion-ia.com/fr/observatoire-ia#dataset" },
    ]);
  });

  it("un fragment d'article sans article à compléter est ignoré", () => {
    expect(fusionnerJsonLd2027([], [{ "@type": "BlogPosting", "@id": ID }])).toEqual([]);
    expect(fusionnerJsonLd2027([], [{ "@context": "x", "@type": "HowTo" }])).toEqual([
      { "@type": "HowTo" },
    ]);
  });

  it("pointEncart : l'encart de la Sélection précède le tableau, jamais entre deux options", () => {
    const a = article(rendre("selection"));
    const encart = a.indexOf('class="pa-encart');
    expect(encart).toBeGreaterThan(a.indexOf("4 sur 4"));
    expect(encart).toBeLessThan(a.indexOf('class="g-synthese"'));
  });

  it("systemeInterdit : jamais Systeme.io sur Sélection ni Comparatif", () => {
    for (const g of ["selection", "comparatif"] as const)
      expect(article(rendre(g))).not.toContain("sy-enc");
  });

  it("sansSommaire : une définition courte n'a pas de sommaire", () => {
    const html =
      "<p>Def.</p>" + ["a", "b", "c"].map((i) => `<h2 id="${i}">T ${i}</h2><p>x</p>`).join("");
    expect(article(rendre("definition", { html }))).not.toContain('class="a-som"');
    expect(article(rendre("analyse", { html }))).toContain('class="a-som"');
  });

  it("Chiffres sans relevé : repli sur Analyse, feuille comprise", () => {
    const h = rendre("chiffres", { releve: null });
    expect(h).toContain("/refonte/pages/blog-gabarit-analyse.css");
    expect(h).not.toContain('class="g-big"');
  });
});

describe("une seule FAQ, un texte montré une fois", () => {
  const items = [{ question: "Une question en plus ?", answer: "Une réponse assez longue ici." }];

  it.each(["faq", "analyse"] as const)(
    "%s : les questions restantes rejoignent la FAQ du corps",
    (gabarit) => {
      const { html } = propsExempleArticle("faq");
      const { restantes, jsonLd } = faqPageUnique(items, html);
      const h = rendre(gabarit, {
        html,
        faqItems: restantes,
        faqSansJsonLd: true,
        jsonLd: [BLOG_POSTING, jsonLd as Record<string, unknown>],
      });
      expect(sansTetes(h)).not.toContain('id="faq"');
      expect(compter(sansTetes(h), "Une réponse assez longue ici.")).toBe(1);
      const pages = graphe(h).filter((n) => n["@type"] === "FAQPage");
      expect(pages).toHaveLength(1);
      expect(pages[0]?.["mainEntity"]).toHaveLength(6);
    },
  );

  it("« L'essentiel » identique au premier paragraphe : montré une seule fois", () => {
    const texte = "La réponse tient en une phrase.";
    const html = `<p>${texte}</p><h2 id="a">Suite</h2><p>x</p>`;
    for (const g of ["analyse", "definition"] as const)
      expect(compter(article(rendre(g, { html, essentiel: texte, releve: null })), texte)).toBe(1);
  });
});

describe("corps réalistes : aucune phrase ni étiquette inventée", () => {
  const corpsDe = (gabarit: GabaritArticle, titre: string, html: string) =>
    article(rendre(gabarit, { titre, html, sommaire: [], releve: null, essentiel: null }));
  const section = (id: string, titre: string, dedans = "<p>Texte.</p>") =>
    `<h2 id="${id}">${titre}</h2>${dedans}`;
  const tableau = (tetes: string[], cellules: string[]) =>
    `<table><thead><tr>${tetes.map((t) => `<th>${t}</th>`).join("")}</tr></thead>` +
    `<tbody><tr>${cellules.map((c) => `<td>${c}</td>`).join("")}</tr></tbody></table>`;

  it("top 10 avec Axion-IA en n° 1 : aucune phrase de méthode ajoutée", () => {
    const html = ["Axion-IA", ..."BCDEFGHIJ"].map((n, i) => section(`o${i}`, `${n}`)).join("");
    const a = corpsDe("selection", "Top 10 du coaching IA", html);
    expect(a).not.toContain("n’est classée dans cette liste");
    expect(a).not.toContain("nous ne notons aucun produit");
    expect(a).not.toContain('data-aeo="neutrality"');
    expect(a).toContain("1 sur 10");
  });

  it("comparatif à 6 colonnes dont « Coût » : ni « aucun prix » ni « aucune note »", () => {
    const html =
      "<p>Intro.</p>" +
      section("a", "Contexte") +
      tableau(
        ["Critère", "Zapier", "Make", "Coût", "Délai", "Pour qui"],
        ["a", "b", "c", "d", "e", "f"],
      );
    const a = corpsDe("comparatif", "Zapier ou Make : lequel choisir ?", html);
    expect(a).toContain('class="cmp-duel"');
    expect(a).not.toContain("Notre méthode");
    expect(a).not.toContain("aucun gagnant désigné");
    expect(a).not.toContain('data-aeo="neutrality"');
    expect(a).not.toContain("aucun prix");
    expect(a).not.toContain("aucune note");
  });

  it("cas sans aucun problème au contrôle : aucune phrase de méthode ajoutée", () => {
    // Quatre sources citées et plus de 1 500 mots : le contrôle des cas ne relève rien.
    const sources = [1, 2, 3, 4]
      .map((n) => `<a href="https://exemple${n}.test/doc">Source ${n}</a>`)
      .join(" ");
    const propre = `<p>${sources} ${"mot ".repeat(1600)}</p>`;
    expect(analyserArticleCas(propre, TYPE_CAS).problemes).toEqual([]);
    const a = corpsDe("cas", "Trier le courrier avec l’IA", propre);
    expect(a).toContain('class="g-ctx"');
    expect(a).not.toContain("g-note");
    expect(a).not.toContain("Aucun client n’est cité");
  });

  it("duel qui conseille une option : seule la phrase de neutralité du corps, telle quelle", () => {
    const phrase = '<p data-aeo="neutrality">Ici, nous conseillons Make.</p>';
    const a = corpsDe(
      "comparatif",
      "Zapier ou Make : lequel choisir ?",
      phrase + section("a", "Contexte") + tableau(["Critère", "Zapier", "Make"], ["a", "b", "c"]),
    );
    expect(compter(a, 'data-aeo="neutrality"')).toBe(1);
    expect(a).toContain("Ici, nous conseillons Make.");
    expect(a).not.toContain("aucun gagnant désigné");
  });

  it("titre « compar… » sans duel : aucune phrase « pour les deux »", () => {
    const a = corpsDe(
      "comparatif",
      "Comparer les outils de transcription",
      section("a", "Outils") + tableau(["Outil", "Usage"], ["x", "y"]),
    );
    expect(a).not.toContain("Mêmes critères pour les deux");
    expect(a).toContain("data-pastille-gabarit");
  });

  it("sélection : un tableau annoncé par sa section reste à sa place", () => {
    const html =
      section("a", "Cadrer le besoin") +
      section(
        "b",
        "Les questions",
        `<p>Le tableau suivant résume les questions à poser.</p>${tableau(["Question"], ["q"])}<p>Ensuite.</p>`,
      ) +
      section("c", "Décider");
    const a = corpsDe("selection", "Choisir un prestataire", html);
    const annonce = a.indexOf("Le tableau suivant");
    const table = a.indexOf("<table");
    expect(table).toBeGreaterThan(annonce);
    expect(table).toBeLessThan(a.indexOf("Ensuite."));
    expect(a).toContain('class="g-tab"');
    expect(a).not.toContain('class="g-synthese"');
    expect(compter(a, "<table")).toBe(1);
  });

  it("faux duel avec « contre » : ni face-à-face, ni ItemList, ni étiquette", () => {
    const html = section("a", "Usages") + tableau(["Usage", "Effet"], ["x", "y"]);
    const titre = "Lutter contre la fraude : 5 usages de l’IA";
    const h = rendre("comparatif", { titre, html, sommaire: [] });
    expect(article(h)).not.toContain('class="cmp-duel"');
    expect(article(h)).not.toContain("data-pastille-gabarit");
    expect(article(h)).not.toContain("Mêmes critères");
    expect(graphe(h).map((n) => n["@type"])).not.toContain("ItemList");
  });

  it("« contre » avec les deux camps en en-têtes : vrai duel", () => {
    const a = corpsDe(
      "comparatif",
      "Cloud contre local : que choisir ?",
      section("a", "Critères") + tableau(["Critère", "Cloud", "Local"], ["x", "y", "z"]),
    );
    expect(a).toContain('class="cmp-duel"');
  });

  it("sélection sans vraie option : pas d'étiquette", () => {
    const a = corpsDe("selection", "Un titre", section("a", "Seule"));
    expect(a).not.toContain("data-pastille-gabarit");
  });

  it("définition : l'ancre #definition reste quand la section est vidée", () => {
    const html = section("definition", "Définition") + section("b", "Suite");
    const a = corpsDe("definition", "Le mot", html);
    expect(a).toContain('id="definition"');
    expect(compter(a, 'id="definition"')).toBe(1);
  });

  it("définition : un <li> qui contient déjà un lien est gardé tel quel", () => {
    const li = '<li><a href="/fr/blog/hallucination">Hallucination</a></li>';
    const html =
      "<p>Def.</p>" + section("t", "Termes liés", `<ul>${li}<li>IA générative</li></ul>`);
    const a = corpsDe("definition", "Le mot", html);
    expect(a).toContain(li);
    expect(a).toContain('href="/fr/glossaire/ia-generative"');
  });

  it("questions-réponses : l'encart ne coupe pas la liste, l'encadré suit la dernière question", () => {
    const a = article(rendre("faq"));
    const derniere = a.indexOf('id="q-5"');
    expect(derniere).toBeGreaterThan(0);
    expect(a.indexOf('class="g-enc"')).toBeGreaterThan(derniere);
    expect(a.slice(a.indexOf('id="q-1"'), derniere)).not.toMatch(
      /class="(?:pa-encart|sy-enc|g-enc)/,
    );
    expect(a.indexOf('class="pa-encart')).toBeGreaterThan(a.indexOf('class="g-enc"'));
  });
});
