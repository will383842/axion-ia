/**
 * Famille « Actualités et connaissances » (v2027) : liste des actualités, brève, liste des connaissances, fiche.
 * - interrupteur : `actualites` allumée (lot 6), `actualite` et `connaissances` éteintes ; chaque page porte `pageNouvelle("<clé>"` et n'importe `_v2027` qu'à la demande ;
 * - garde des valeurs interdites sur les sources de la famille ; liens sortants = pages sur disque ;
 * - rendu serveur : un seul h1, JSON-LD, FAQ visible = FAQPage, chaîne de pagination, aucun lien perdu ;
 * - feuille de la famille : sans hex, sous `.p27`, ≤ 8 Ko gzip.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { REFONTE } from "@/lib/refonte/pages";
import { sansCommentaires, trouverInterdits } from "./outils/garde-valeurs";
import { lienResolu } from "./outils/liens";

const BREVES = [
  {
    publishedAt: new Date("2026-12-15T09:00:00Z"),
    readingTime: 3,
    featuredImage: null,
    featuredImageAltFr: null,
    newsCategory: "Outils",
    newsSourceName: "Éditeur de l’outil",
    category: { slug: "blog-audits-ia" },
    translations: [{ slug: "brève-une", title: "Une brève à la une", excerpt: "Son extrait." }],
  },
  {
    publishedAt: new Date("2026-12-12T09:00:00Z"),
    readingTime: 2,
    featuredImage: "/images/photo.webp",
    featuredImageAltFr: "Une photo",
    newsCategory: null,
    newsSourceName: null,
    category: null,
    translations: [{ slug: "seconde-breve", title: "Seconde brève", excerpt: null }],
  },
];

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: async () => BREVES, count: async () => BREVES.length },
    contentCitation: {
      findMany: async () => [
        {
          externalReference: {
            url: "https://www.insee.fr/fr/statistiques/9025878",
            title: "Insee Première",
            publisher: "Insee",
            publishedAt: null,
          },
        },
      ],
    },
  },
}));
vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => [
    {
      slug: "autre-breve",
      title: "Une autre brève",
      excerpt: "Extrait lié.",
      category: null,
      publishedAt: "12 déc. 2026",
      readingTime: "2 min",
      source: "db",
      type: "news",
    },
  ],
  segmentForArticleType: (t: string) => (t === "news" ? "actualites" : t),
}));
vi.mock("@/server/content-gen/blog/loader", () => ({
  loadAdjacentArticlesByType: async () => ({
    prev: { title: "Brève précédente", href: "/fr/actualites/precedente" },
    next: null,
  }),
  loadPeopleAlsoAsk: async () => [
    { question: "Une question liée ?", href: "/fr/actualites/question-liee" },
  ],
}));
vi.mock("@/components/services/ServiceOfferBlock", () => ({ ServiceOfferBlock: () => null }));
vi.mock("@/lib/knowledge/readers", () => ({ getServiceForEntrySlug: async () => null }));
vi.mock("@/lib/knowledge/related-entries", () => ({
  findRelatedKbEntries: async () => [
    { slug: "fiche-a", title: "Fiche A", excerpt: "Résumé A", type: "guide" },
    { slug: "fiche-b", title: "Fiche B", excerpt: null, type: "comparison" },
  ],
}));

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const A = "src/app/[locale]";
const CLES = ["actualites", "actualite", "connaissances"] as const;
const PAGES: ReadonlyArray<[string, string, string]> = [
  ["actualites", `${A}/actualites/page.tsx`, "./_v2027/"],
  ["actualite", `${A}/actualites/[slug]/page.tsx`, "./_v2027/"],
  ["connaissances", `${A}/connaissances/[slug]/page.tsx`, "./_v2027/"],
  ["connaissances", `${A}/connaissances/_views/KbListingView.tsx`, "../_v2027/"],
];
const SOURCES_FAMILLE = [
  `${A}/actualites/_v2027/Corps.tsx`,
  `${A}/actualites/_v2027/commun.tsx`,
  `${A}/actualites/_v2027/contenu-2027.ts`,
  `${A}/actualites/_v2027/donnees.ts`,
  `${A}/actualites/_v2027/meta-2027.ts`,
  `${A}/actualites/[slug]/_v2027/Corps.tsx`,
  `${A}/connaissances/_v2027/CorpsListe.tsx`,
  `${A}/connaissances/_v2027/contenu-2027.ts`,
  `${A}/connaissances/_v2027/meta-2027.ts`,
  `${A}/connaissances/_v2027/visuel.tsx`,
  `${A}/connaissances/[slug]/_v2027/CorpsFiche.tsx`,
];

const texte = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&");
const h1 = (html: string) =>
  [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) =>
    texte(m[1] ?? "")
      .replace(/\s+/g, " ")
      .trim(),
  );

describe("interrupteur", () => {
  it("les trois clés de la famille sont allumées (« actualite » et « connaissances » au lot 8)", () => {
    for (const cle of CLES) {
      expect((REFONTE.pages as Record<string, string>)[cle], cle).toBe("nouvelle");
    }
  });
  it("chaque page porte pageNouvelle(<clé>) et n'importe _v2027 qu'à la demande", () => {
    for (const [cle, f, dossier] of PAGES) {
      const src = sansCommentaires(lire(f));
      expect(src, f).toContain(`pageNouvelle("${cle}"`);
      expect(src, f).toContain(`await import("${dossier}`);
      expect(src, f).not.toMatch(/^import .*_v2027/m);
    }
  });
  it("les métadonnées de brève et de fiche gardent leur source (title, description, Open Graph)", () => {
    const breve = lire(`${A}/actualites/[slug]/page.tsx`);
    expect(breve).toContain('avecApercu("actualite", meta)');
    expect(lire(`${A}/connaissances/[slug]/page.tsx`)).toContain(
      'avecApercu("connaissances", meta)',
    );
  });
});

describe("garde des valeurs interdites et liens", () => {
  it("aucune valeur interdite dans les sources de la famille (sans commentaires)", () => {
    for (const f of SOURCES_FAMILLE) {
      expect(trouverInterdits(sansCommentaires(lire(f))), f).toEqual([]);
    }
  });
  it("aucun prix ni « Diagnostic IA » écrit dans les sources", () => {
    for (const f of SOURCES_FAMILLE) {
      expect(sansCommentaires(lire(f)), f).not.toMatch(/\d\s?€|€\s?\d|MICRO_DIAGNOSTIC/);
    }
  });
  it("aucune « menthe », aucun « PME » seul dans les textes de la famille", () => {
    for (const f of SOURCES_FAMILLE) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/menthe/i);
      expect(src, f).not.toMatch(/\bPME\b/);
    }
  });
  it("chaque lien /fr/… écrit dans les sources est une page sur disque ou une redirection", () => {
    const manquants: string[] = [];
    for (const f of SOURCES_FAMILLE) {
      for (const m of sansCommentaires(lire(f)).matchAll(/["'`](\/fr\/[a-z0-9\-/]+)["'`]/g)) {
        const h = (m[1] ?? "").replace(/^\/fr/, "");
        if (!lienResolu(h)) manquants.push(`${f} : ${m[1]}`);
      }
    }
    expect(manquants).toEqual([]);
  });
});

describe("rendu serveur : liste des actualités", () => {
  it("un h1, la brève à la une, toutes les brèves liées, flux RSS, FAQ visible = FAQPage, ItemList", async () => {
    const { CorpsActualites2027 } = await import(`@/app/[locale]/actualites/_v2027/Corps`);
    const html = renderToStaticMarkup(await CorpsActualites2027());
    expect(h1(html)).toEqual(["Actualités IA pour dirigeants : ce qui sert vos résultats"]);
    expect(html).toContain("Lire les analyses du blog");
    expect(html).toContain(
      "Pour commencer : un échange, en visio ou par téléphone, gratuit, sans engagement.",
    );
    expect((html.match(/Réserver un appel/g) ?? []).length).toBe(1);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("/refonte/pages/actualites-connaissances.css");
    expect(html).toContain('href="/fr/actualites/feed.xml"');
    expect(html).toContain("À la une · Outils");
    for (const b of BREVES) {
      expect(html).toContain(`href="/fr/actualites/${b.translations[0]?.slug}"`);
    }
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('"@type":"ItemList"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    const questions = [...html.matchAll(/data-faq-q[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(questions).toHaveLength(4);
    expect((html.match(/"@type":"Question"/g) ?? []).length).toBe(4);
    expect(html).toContain("data-en-bref");
    expect(html).not.toMatch(/\b4 h\b|1 jour|1 mois/);
  });
  it("un seul « Accueil » visible (fil d'Ariane, sans lien de retour en double), un seul BreadcrumbList", async () => {
    const { CorpsActualites2027 } = await import(`@/app/[locale]/actualites/_v2027/Corps`);
    const html = renderToStaticMarkup(await CorpsActualites2027());
    const visible = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
    expect(visible.match(/Accueil/g)).toHaveLength(1);
    expect(html).not.toContain('class="ac-retour"');
    expect(html.match(/"@type":"BreadcrumbList"/g)).toHaveLength(1);
  });
  it("métadonnées : title et description de la fiche SEO, flux RSS annoncé", async () => {
    const { metaActualites2027 } = await import(`@/app/[locale]/actualites/_v2027/meta-2027`);
    const m = await metaActualites2027();
    expect(JSON.stringify(m.title)).toContain("Actualités IA pour dirigeants : l’essentiel");
    expect(m.description).toContain("Chaque brève cite sa source");
    expect(JSON.stringify(m.alternates)).toContain("/fr/actualites/feed.xml");
  });
});

describe("rendu serveur : brève", () => {
  const t = {
    slug: "brève-une",
    title: "Un assistant IA pour trier vos e-mails : ce que cela change",
    excerpt: "Un outil propose de classer la boîte mail par urgence.",
    metaTitle: null,
    metaDescription: null,
    ogImage: null,
    body: "<h2>Ce que cela change</h2><p>Une boîte mail très remplie se lit mal.</p><h2>Ses limites</h2><p>Un message mal classé reste possible.</p><h2>Pour essayer</h2><p>Sur une seule boîte.</p>",
    bodyText: "Ce que cela change. Une boîte mail très remplie se lit mal.",
    updatedAt: new Date("2026-12-16T09:00:00Z"),
    article: {
      id: "a1",
      publishedAt: new Date("2026-12-15T09:00:00Z"),
      createdAt: new Date("2026-12-15T08:00:00Z"),
      newsSourceUrl: "https://exemple.invalid/source",
      newsSourceName: "Éditeur de l’outil",
      newsCategory: "Outils",
      publishedAtDateline: null,
      keyTakeaway: "À tester sur une seule boîte d’abord.",
      expertQuoteName: "Une experte",
      expertQuoteTitle: "Directrice",
      expertQuoteText: "Citation d’expert.",
      faqJson: [
        { question: "Qui décide de ce qui part ?", answer: "Vous. L’outil trie et propose." },
        { question: "Comment l’essayer ?", answer: "Sur une seule boîte, quelques jours." },
      ],
      featuredImage: null,
      featuredImageAltFr: null,
      featuredImagePhotographerName: null,
      featuredImagePhotographerUrl: null,
      indexationTier: "tier_1_indexable",
      category: { id: "c1", slug: "blog-audits-ia" },
      author: null,
    },
  };
  it("un h1, source, sommaire, sources citées, FAQ = FAQPage unique, NewsArticle, brèves liées, mention IA", async () => {
    const { CorpsActualite2027 } = await import(`@/app/[locale]/actualites/[slug]/_v2027/Corps`);
    const html = renderToStaticMarkup(await CorpsActualite2027({ t: t as never, slug: t.slug }));
    expect(h1(html)).toEqual(["Un assistant IA pour trier vos e-mails : ce que cela change"]);
    expect(html).toContain('"@type":"NewsArticle"');
    expect((html.match(/"@type":"FAQPage"/g) ?? []).length).toBe(1);
    expect(html).toContain("Lire la source d’origine");
    expect(html).toContain("Dans cette brève");
    expect(html).toContain("À tester sur une seule boîte d’abord.");
    expect(html).toContain("Insee Première");
    expect(html).toContain(
      "Brève rédigée avec l’aide d’une IA générative, puis contrôlée avant publication.",
    );
    expect(html).toContain('href="/fr/actualites/autre-breve"');
    expect(html).toContain('href="/fr/actualites/precedente"');
    expect(html).not.toContain("/fr/fr/");
    // Maquette : pas de bloc « Questions associées » dans le corps.
    expect(html).not.toContain("Questions associées");
    expect(html).toContain("Citation d’expert");
    expect(html).toContain('"@type":"ItemList"');
    expect(html).toContain('rel="alternate" type="text/markdown"');
    expect(html).toContain("data-en-bref");
  });
});

describe("rendu serveur : connaissances", () => {
  const items = Array.from({ length: 8 }, (_, i) => ({
    slug: `fiche-${i}`,
    title: `Fiche numéro ${i}`,
    excerpt: i < 3 ? "En 2025, 18 % des entreprises utilisent l’IA (Insee)." : "Un résumé.",
    type: i < 3 ? "fact" : "guide",
    publishedAt: new Date("2026-11-18T09:00:00Z"),
    readingTime: 2,
  }));
  it("page 1 : un h1, fiches liées, chaîne suivant, FAQ, positions absolues", async () => {
    const { CorpsConnaissances2027 } = await import(
      `@/app/[locale]/connaissances/_v2027/CorpsListe`
    );
    const html = renderToStaticMarkup(
      <CorpsConnaissances2027 page={1} totalPages={3} parPage={48} items={items} />,
    );
    expect(h1(html)).toEqual(["Base de connaissances IA : des repères pour décider"]);
    for (const f of items) expect(html).toContain(`href="/fr/connaissances/${f.slug}"`);
    expect(html).toContain('rel="next" href="/fr/connaissances/page/2"');
    expect(html).not.toContain('rel="prev"');
    expect(html).toContain("18 %");
    // Mise en avant : une grande tuile et les suivantes, chiffres en grand.
    expect(html.match(/class="kv-tuile [^"]*kv-tuile--une"/g)).toHaveLength(1);
    expect(html).toContain('<p class="kv-nb">18 %</p>');
    // Chaque fiche est liée une seule fois (mise en avant OU groupe de famille).
    for (const f of items) {
      expect(html.match(new RegExp(`href="/fr/connaissances/${f.slug}"`, "g"))).toHaveLength(1);
    }
    expect((html.match(/"@type":"Question"/g) ?? []).length).toBe(4);
    expect(html).toContain('"position":1,');
    // Héros de la maquette : champ de recherche, chiffre Insee, « Mis à jour le », bouton « Voir toutes les fiches ».
    expect(html).toContain("Rechercher une fiche");
    expect(html).toContain('action="/fr/recherche"');
    expect(html).toContain("Insee, 2025");
    expect(html).toContain("Mis à jour le");
    expect(html).toContain("Voir toutes les fiches");
  });
  it("page 1 : un seul « Accueil » visible ; page 2 : lien de retour vers la liste", async () => {
    const { CorpsConnaissances2027 } = await import(
      `@/app/[locale]/connaissances/_v2027/CorpsListe`
    );
    const rendre = (page: number) =>
      renderToStaticMarkup(
        <CorpsConnaissances2027 page={page} totalPages={3} parPage={48} items={items} />,
      );
    const visible = rendre(1)
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ")
      .replace(/<[^>]+>/g, " ");
    expect(visible.match(/Accueil/g)).toHaveLength(1);
    expect(rendre(1)).not.toContain('class="ac-retour"');
    expect(rendre(2)).toContain('class="ac-retour" href="/fr/connaissances"');
  });
  it("page 3 : précédent, pas de suivant, pas de FAQ, positions à partir de 97", async () => {
    const { CorpsConnaissances2027 } = await import(
      `@/app/[locale]/connaissances/_v2027/CorpsListe`
    );
    const html = renderToStaticMarkup(
      <CorpsConnaissances2027 page={3} totalPages={3} parPage={48} items={items} />,
    );
    expect(h1(html)).toEqual(["Base de connaissances IA : des repères pour décider"]);
    expect(html).toContain('rel="prev" href="/fr/connaissances/page/2"');
    expect(html).not.toContain('rel="next"');
    expect(html).toContain('"position":97,');
    expect(html).not.toContain('"@type":"FAQPage"');
  });
  it("fiche : un h1, chiffre-clé, sources, sommaire, fiches liées, Article + Person, aucune FAQ inventée", async () => {
    vi.doMock("@/lib/knowledge/public-fetch", () => ({ fetchPublicKbBySlug: async () => null }));
    const { CorpsConnaissance2027 } = await import(
      `@/app/[locale]/connaissances/[slug]/_v2027/CorpsFiche`
    );
    const entry = {
      slug: "insee-18",
      title: "Part des entreprises qui utilisent l’IA",
      excerpt: "En 2025, 18 % des entreprises de 10 salariés ou plus utilisent l’IA (selon Insee).",
      body: '<h2>Ce que le chiffre veut dire</h2><p>Moins d’une entreprise sur cinq.</p><h2>Ce qu’il ne dit pas</h2><p>Pas la qualité.</p><h2>Sources</h2><ul><li><a href="https://www.insee.fr/fr/statistiques/9025878">Insee Première</a></li></ul>',
      type: "fact",
      publishedAt: new Date("2026-11-18T09:00:00Z"),
      updatedAt: new Date("2026-12-16T09:00:00Z"),
      readingTime: 2,
      wordCount: 120,
      metaTitle: null,
      metaDescription: null,
    };
    const html = renderToStaticMarkup(await CorpsConnaissance2027({ entry: entry as never }));
    expect(h1(html)).toEqual(["Part des entreprises qui utilisent l’IA"]);
    expect(html).toContain("Fiche chiffre");
    expect(html).toContain('data-aeo="answer"');
    expect(html).toContain('"@type":"Article"');
    expect(html).toContain('"@type":"Person"');
    expect(html).toContain('class="ac-corps ac-corps--lat"');
    expect(html).not.toContain('"@type":"FAQPage"');
    expect(html).toContain('href="/fr/connaissances/fiche-a"');
    expect(html).toContain(
      "Fiche rédigée avec l’aide d’une IA générative, puis contrôlée avant publication.",
    );
    // « À lire aussi » rétabli (articles connexes, lien avec préfixe de langue) ; pas de second appel commercial
    // « Aller plus loin » : la prestation rattachée est une carte de la colonne (aucune ici : fiche sans service).
    expect(texte(html).replace(/\s+/g, " ")).toContain("À lire aussi");
    expect(html).toContain('href="/fr/actualites/autre-breve"');
    expect(html).not.toContain("Aller plus loin");
    expect(html).not.toContain("Prestation liée");
    expect(html).toContain('rel="alternate" type="text/markdown"');
  });
});

describe("connaissances : titre coupé en base, grand chiffre, étiquettes", () => {
  const COUPE =
    "L'AI Act européen (Règlement UE 2024/1689) est entré en vigueur le 1er août 2024, avec une application par étapes : prat…";
  const ENTIER =
    "L'AI Act européen (Règlement UE 2024/1689) est entré en vigueur le 1er août 2024…";
  const fiche = {
    slug: "kb-fact-ai-act-001-fr",
    title: COUPE,
    excerpt: "Le matin, un échange ; l'après-midi, pendant 4 heure",
    type: "industry_use_case",
    publishedAt: new Date("2026-11-18T09:00:00Z"),
    readingTime: 2,
  };
  const jsonLd = (html: string) =>
    [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("");

  it("fiche : H1, fil d'Ariane et JSON-LD sans mot coupé, sans la grande taille", async () => {
    const { CorpsConnaissance2027 } = await import(
      `@/app/[locale]/connaissances/[slug]/_v2027/CorpsFiche`
    );
    const entry = {
      ...fiche,
      body: "<p>Texte.</p>",
      updatedAt: new Date("2026-12-16T09:00:00Z"),
      wordCount: 120,
      metaTitle: null,
      metaDescription: null,
    };
    const html = renderToStaticMarkup(await CorpsConnaissance2027({ entry: entry as never }));
    expect(h1(html)).toEqual([ENTIER]);
    expect(html.match(/<h1[^>]*>/)?.[0]).not.toContain("p27-h--large");
    expect(texte(html)).not.toContain("prat…");
    expect(html).toMatch(/<li aria-current="page">L[^<]*août 2024…<\/li>/);
    // JSON-LD : le titre affiché (BreadcrumbList et Article), plus jamais le titre coupé au milieu d'un mot.
    expect(jsonLd(html)).not.toContain("prat…");
    expect(jsonLd(html).split(ENTIER).length - 1).toBeGreaterThanOrEqual(2);
    expect(html).toMatch(/<p class="kv-pastille kv-t--reglement">[\s\S]{0,600}?Règlement<\/p>/);
    // Pas de chiffre lisible seul : pas de grand chiffre, le pictogramme de la famille à la place.
    expect(html).not.toContain('class="kv-id-nb');
    expect(html).toContain('class="kv-id-v kv-id-v--picto"');
  });
  it("liste : carte sans « 4 heure », titre sans mot coupé, étiquette juste ; ItemList au titre affichable", async () => {
    const { CorpsConnaissances2027 } = await import(
      `@/app/[locale]/connaissances/_v2027/CorpsListe`
    );
    const html = renderToStaticMarkup(
      <CorpsConnaissances2027 page={1} totalPages={1} parPage={48} items={[fiche]} />,
    );
    expect(html).not.toMatch(/class="kv-nb">4/);
    expect(texte(html)).not.toContain("4 heure");
    expect(texte(html)).toContain(ENTIER);
    expect(texte(html)).not.toContain("prat…");
    expect(html).toContain('<span class="kv-fam">Règlement</span>');
    expect(jsonLd(html)).not.toContain("prat…");
    expect(jsonLd(html)).toContain(ENTIER);
  });
  it("étiquettes : par type, par famille pour les fiches importées, « Repère » sinon", async () => {
    const { libelleType2027 } = await import(`@/app/[locale]/connaissances/_v2027/contenu-2027`);
    const cas: ReadonlyArray<[string, string, string]> = [
      ["industry_use_case", "kb-fact-ai-act-001-fr", "Règlement"],
      ["industry_use_case", "kb-fact-roi-ia-001-fr", "Fiche chiffre"],
      ["industry_use_case", "kb-fact-ville-006-fr", "Territoire"],
      ["industry_use_case", "kb-fact-audit-002-fr", "Audit IA"],
      ["industry_use_case", "kb-fact-web-001-fr", "Site web"],
      ["industry_use_case", "kb-fact-inconnue-001-fr", "Repère"],
      ["industry_use_case", "un-devis-plus-rapide", "Exemple concret"],
      ["comparison", "a-ou-b", "Comparatif"],
      ["glossary_term", "rag", "Définition"],
      ["implementation_playbook", "x", "Méthode"],
      ["type_inconnu", "x", "Repère"],
    ];
    for (const [type, slug, attendu] of cas) expect(libelleType2027(type, slug)).toBe(attendu);
  });
});

describe("feuille de la famille", () => {
  const brut = lire("public/refonte/pages/actualites-connaissances.css");
  const css = brut.replace(/\/\*[\s\S]*?\*\//g, "");
  it("aucun hex, aucun rgba, aucun nom de couleur « menthe »", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(|menthe/i);
  });
  it("toutes les règles sont sous .p27", () => {
    const hors = [...css.matchAll(/([^{}@]+)\{/g)]
      .map((m) => (m[1] ?? "").trim())
      .filter((s) => s && !/^(?:from|to|\d+%|media\b.*)$/.test(s))
      .flatMap((s) => s.split(","))
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith(".p27"));
    expect(hors).toEqual([]);
  });
  it("≤ 8 Ko gzip", () => {
    expect(gzipSync(brut).length).toBeLessThanOrEqual(8 * 1024);
  });
  it("aucune taille de police en px sous 16", () => {
    for (const m of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(16);
    }
  });
});

describe("actualité retirée", () => {
  it("habillage 2027 : un seul h1 (le titre), feuille de la 404, retour aux actualités, aucun mot interdit", async () => {
    const { ActualiteRetiree2027 } =
      await import("@/app/[locale]/actualites/[slug]/_v2027/Retiree");
    for (const raison of ["archived", "rolled_back"] as const) {
      const html = renderToStaticMarkup(
        <ActualiteRetiree2027 titre="Une brève retirée" raison={raison} locale="fr" />,
      );
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html).toContain("Une brève retirée</h1>");
      expect(html).toContain("/refonte/pages/erreur.css");
      expect(html).toContain('href="/fr/actualites"');
      expect(html).toContain('href="/fr/contact"');
      expect(trouverInterdits(html.replace(/<[^>]+>/g, " "))).toEqual([]);
    }
  });
});
