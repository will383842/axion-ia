/**
 * Lot B3 (v2027) : cartographie, outils IA (liste + fiche outil), guides (liste + guide pilier).
 * - interrupteur : les cinq clés valent « ancienne » ; chaque page porte `pageNouvelle("<clé>"` et n'importe `_v2027` à la demande ;
 * - garde des valeurs interdites sur les sources et sur le HTML rendu ; liens sortants = pages sur disque ;
 * - rendu serveur : un seul h1, `data-en-bref`, FAQ visible = FAQPage, JSON-LD, un seul bouton d'appel ;
 * - feuille de la famille : sans hex, sous `.p27`, ≤ 8 Ko gzip, aucun texte sous 16 px.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { REFONTE } from "@/lib/refonte/pages";
import { prixJourneeIa } from "@/content/offre";
import { STACK_TOOLS } from "@/content/stack-ia";
import { getStackToolByDetailSlug } from "@/content/stack-ia-details";
import { sansCommentaires, trouverInterdits } from "./outils/garde-valeurs";
import { lienResolu } from "./outils/liens";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    prefetch,
    children,
    className,
  }: {
    href: string;
    prefetch?: boolean;
    children: ReactNode;
    className?: string;
  }) => createElement("a", { href, className, "data-prefetch": String(prefetch) }, children),
}));
vi.mock("@/components/content-gen/ArticleNewsletterInline", () => ({
  ArticleNewsletterInline: () => createElement("aside", { "data-aeo": "newsletter" }),
}));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => [
    {
      slug: "autre-article",
      title: "Un autre article",
      excerpt: "Extrait lié.",
      category: null,
      publishedAt: "12 déc. 2026",
      readingTime: "2 min",
      source: "db",
      type: "blog",
    },
  ],
  segmentForArticleType: (t: string) => (t === "guides" ? "guides" : "blog"),
}));
vi.mock("@/server/content-gen/blog/loader", () => ({
  loadAdjacentArticlesByType: async () => ({
    prev: { title: "Guide précédent", href: "/fr/guides/precedent" },
    next: null,
  }),
  loadPeopleAlsoAsk: async () => [],
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({
  InfographiesDeLaPage: ({ chemin }: { chemin: string }) =>
    createElement("div", { "data-infographies": chemin }),
}));

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const A = "src/app/[locale]";
const CLES = ["cartographie", "stack-ia", "stack-ia-outil", "guides", "guide"] as const;
const PAGES: ReadonlyArray<[string, string]> = [
  ["cartographie", `${A}/cartographie/page.tsx`],
  ["stack-ia", `${A}/stack-ia/page.tsx`],
  ["stack-ia-outil", `${A}/stack-ia/[tool]/page.tsx`],
  ["guides", `${A}/guides/page.tsx`],
  ["guide", `${A}/guides/[slug]/page.tsx`],
];
const SOURCES = [
  `${A}/cartographie/_v2027/Corps.tsx`,
  `${A}/cartographie/_v2027/contenu-2027.ts`,
  `${A}/cartographie/_v2027/jsonld-2027.ts`,
  `${A}/cartographie/_v2027/meta-2027.ts`,
  `${A}/stack-ia/_v2027/Corps.tsx`,
  `${A}/stack-ia/_v2027/contenu-2027.ts`,
  `${A}/stack-ia/_v2027/meta-2027.ts`,
  `${A}/stack-ia/[tool]/_v2027/Corps.tsx`,
  `${A}/stack-ia/[tool]/_v2027/contenu-2027.ts`,
  `${A}/stack-ia/[tool]/_v2027/jsonld-2027.ts`,
  `${A}/stack-ia/[tool]/_v2027/meta-2027.ts`,
  `${A}/guides/_v2027/CorpsListe.tsx`,
  `${A}/guides/_v2027/contenu-2027.ts`,
  `${A}/guides/_v2027/meta-2027.ts`,
  `${A}/guides/[slug]/_v2027/Corps.tsx`,
  "src/components/pages-2027/ressources/commun.tsx",
];

const texte = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');
/** Le prix de la Journée IA est LU du registre : il ne compte pas comme un prix « écrit en dur ». */
const sansPrixRegistre = (t: string) => t.split(prixJourneeIa("fr")).join("");
const h1 = (html: string) =>
  [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) =>
    texte(m[1] ?? "")
      .replace(/\s+/g, " ")
      .trim(),
  );

describe("interrupteur", () => {
  it("les cinq clés du lot valent « nouvelle »", () => {
    for (const cle of CLES) {
      expect((REFONTE.pages as Record<string, string>)[cle], cle).toBe("nouvelle");
    }
  });
  it("chaque page porte pageNouvelle(<clé>) et n'importe _v2027 qu'à la demande", () => {
    for (const [cle, f] of PAGES) {
      const src = sansCommentaires(lire(f));
      expect(src, f).toContain(`pageNouvelle("${cle}"`);
      expect(src, f).toMatch(/await import\("\.\/_v2027\//);
      expect(src, f).not.toMatch(/^import .*_v2027/m);
    }
  });
  it("les métadonnées de la version nouvelle passent par avecApercu", () => {
    for (const [cle, f] of PAGES) {
      expect(lire(f), f).toMatch(new RegExp(`avecApercu\\(\\s*"${cle}"`));
    }
  });
});

describe("garde des valeurs interdites et liens", () => {
  it("aucune valeur interdite dans les sources (sans commentaires)", () => {
    for (const f of SOURCES) {
      expect(trouverInterdits(sansCommentaires(lire(f))), f).toEqual([]);
    }
  });
  it("aucun prix ni « Diagnostic IA » ni délai de rapport écrit dans les sources", () => {
    for (const f of SOURCES) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/\d\s?€|€\s?\d|MICRO_DIAGNOSTIC|jours? ouvrés|DELAI_RAPPORT/);
    }
  });
  it("aucune « menthe », aucun « PME » seul, aucun « Axion-IA » sans « .com » dans les sources", () => {
    for (const f of SOURCES) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/menthe/i);
      expect(src, f).not.toMatch(/\bPME\b/);
      expect(src, f).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });
  it("chaque lien /fr/… écrit dans les sources est une page sur disque ou une redirection", () => {
    const manquants: string[] = [];
    for (const f of SOURCES) {
      for (const m of sansCommentaires(lire(f)).matchAll(/["'`](\/fr\/[a-z0-9\-/]+)["'`]/g)) {
        const h = (m[1] ?? "").replace(/^\/fr/, "");
        if (!lienResolu(h)) manquants.push(`${f} : ${m[1]}`);
      }
    }
    expect(manquants).toEqual([]);
  });
});

describe("rendu serveur : cartographie", () => {
  it("un h1, en bref, services, déroulé sans délai, exemple fictif, FAQ visible = FAQPage, un bouton d'appel", async () => {
    const { CorpsCartographie2027 } = await import(`@/app/[locale]/cartographie/_v2027/Corps`);
    const html = renderToStaticMarkup(<CorpsCartographie2027 />);
    expect(h1(html)).toEqual(["Cartographie IA de l’entreprise : où gagner temps et marge"]);
    expect(html).toContain("data-en-bref");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("/refonte/pages/galerie-guides-stack.css");
    expect(html).toContain("Service par");
    expect(html).toContain("Ressources humaines");
    expect(html).toContain("Le rapport complet.");
    expect(html).not.toMatch(/jours? ouvrés/);
    expect(html).toContain("Un exemple");
    expect(html).toContain("ce n’est pas un résultat client");
    expect((html.match(/Réserver un appel/g) ?? []).length).toBe(1);
    const questions = [...html.matchAll(/data-faq-q[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(questions).toHaveLength(5);
    expect((html.match(/"@type":"Question"/g) ?? []).length).toBe(5);
    expect((html.match(/"@type":"FAQPage"/g) ?? []).length).toBe(1);
    expect(html).toContain('"@type":"Service"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(texte(html)).toContain(prixJourneeIa("fr"));
    expect(trouverInterdits(sansPrixRegistre(texte(html)))).toEqual([]);
    expect(texte(html)).not.toMatch(/\bPME\b/);
  });
  it("métadonnées : title et description de la fiche SEO", async () => {
    const { metaCartographie2027 } = await import(`@/app/[locale]/cartographie/_v2027/meta-2027`);
    const m = await metaCartographie2027();
    expect(JSON.stringify(m.title)).toContain("Cartographie IA de l’entreprise, sur place");
    expect(m.description).toContain("service par service");
  });
});

describe("rendu serveur : outils IA", () => {
  it("liste : un h1, 11 fiches liées, 5 familles, ce qu'on a écarté, FAQ visible = FAQPage, ItemList", async () => {
    const { CorpsStack2027 } = await import(`@/app/[locale]/stack-ia/_v2027/Corps`);
    const html = renderToStaticMarkup(<CorpsStack2027 />);
    expect(h1(html)).toEqual(["Outils IA en entreprise : lesquels vous font gagner du temps ?"]);
    expect(html).toContain("data-en-bref");
    for (const t of STACK_TOOLS) expect(html).toContain(`href="/fr/stack-ia/${t.id}"`);
    expect((html.match(/class="gg-verbe"/g) ?? []).length).toBe(5);
    expect(html).toContain("Ce qu’on a");
    expect((html.match(/"@type":"Question"/g) ?? []).length).toBe(4);
    expect(html).toContain('"@type":"ItemList"');
    expect(html).toContain('"@type":"CollectionPage"');
    expect((html.match(/Réserver un appel/g) ?? []).length).toBe(1);
    expect(trouverInterdits(texte(html))).toEqual([]);
  });
  it.each(STACK_TOOLS.map((t) => t.id))(
    "fiche %s : un h1, rôle, limites, verdict, FAQ, aucun interdit",
    async (id) => {
      const resolved = getStackToolByDetailSlug(id);
      expect(resolved).toBeDefined();
      const { CorpsOutil2027 } = await import(`@/app/[locale]/stack-ia/[tool]/_v2027/Corps`);
      const html = renderToStaticMarkup(
        <CorpsOutil2027 tool={resolved!.tool} detail={resolved!.detail} />,
      );
      expect(h1(html)).toEqual([`${resolved!.tool.name} en entreprise : à quoi ça sert`]);
      expect(html).toContain("data-en-bref");
      for (const ancre of ["role", "limites", "verdict", "faq"]) {
        expect(html, ancre).toContain(`id="${ancre}"`);
      }
      expect((html.match(/"@type":"Question"/g) ?? []).length).toBe(4);
      expect((html.match(/"@type":"FAQPage"/g) ?? []).length).toBe(1);
      expect(html).toContain('"@type":"BreadcrumbList"');
      expect(html).toContain('href="/fr/stack-ia"');
      expect(trouverInterdits(texte(html))).toEqual([]);
      expect(texte(html)).not.toMatch(/\bPME\b/);
    },
  );
});

describe("rendu serveur : guides", () => {
  const guide = (n: number) => ({
    slug: `guide-${n}`,
    title: `Guide numéro ${n} : un titre`,
    excerpt: "Un extrait du guide.",
    publishedAt: new Date("2026-11-10T09:00:00Z"),
    updatedAt: new Date("2026-12-15T09:00:00Z"),
    readingTimeMinutes: 6,
    featuredImage: null,
    featuredImageAlt: null,
    photographerName: null,
    photographerUrl: null,
  });
  it("liste : un h1, chaque guide lié, FAQ visible = FAQPage, ItemList", async () => {
    const { CorpsGuides2027 } = await import(`@/app/[locale]/guides/_v2027/CorpsListe`);
    const html = renderToStaticMarkup(<CorpsGuides2027 guides={[guide(1), guide(2)]} />);
    expect(h1(html)).toEqual(["Guides IA pour dirigeants : piloter plutôt que subir"]);
    expect(html).toContain('href="/fr/guides/guide-1"');
    expect(html).toContain('href="/fr/guides/guide-2"');
    expect(html).toContain("data-en-bref");
    expect((html.match(/"@type":"Question"/g) ?? []).length).toBe(4);
    expect(html).toContain('"@type":"ItemList"');
    expect((html.match(/Réserver un appel/g) ?? []).length).toBe(1);
    expect(trouverInterdits(texte(html))).toEqual([]);
  });
  it("liste vide : la page reste utile (liens blog, outils, connaissances), sans ItemList", async () => {
    const { CorpsGuides2027 } = await import(`@/app/[locale]/guides/_v2027/CorpsListe`);
    const html = renderToStaticMarkup(<CorpsGuides2027 guides={[]} />);
    expect(h1(html)).toHaveLength(1);
    expect(html).toContain('href="/fr/blog"');
    expect(html).toContain('href="/fr/stack-ia"');
    expect(html).not.toContain('"@type":"ItemList"');
    expect((html.match(/"@type":"Question"/g) ?? []).length).toBe(4);
  });
  it("guide : un h1, étapes ou corps, sommaire, sources, FAQ, mention IA, chaîne précédente", async () => {
    const { CorpsGuide2027 } = await import(`@/app/[locale]/guides/[slug]/_v2027/Corps`);
    const g = {
      ...guide(1),
      title: "Premiers pas avec l’IA en entreprise : le guide",
      body: "<h2>Choisir une tâche</h2><p>Une tâche répétitive.</p><h2>Essayer</h2><p>Sur des cas réels.</p><h2>Vérifier</h2><p>Comparez.</p>",
      tier: "tier_1_indexable" as const,
      steps: [],
      hasStructuredSteps: false,
      faqItems: [{ question: "Par où commencer ?", answer: "Par une tâche répétitive précise." }],
      citations: [{ name: "Insee Première", url: "https://www.insee.fr/fr/statistiques/9025878" }],
      keyTakeaway: "Commencer petit.",
      expertQuote: null,
    };
    // Texte du site seul : la publicité partenaire (« offerts ») a ses essais dans guide-2027.
    vi.stubEnv("PARRAINAGE_BLOC", "off");
    const html = renderToStaticMarkup(await CorpsGuide2027({ guide: g as never, slug: g.slug }));
    expect(h1(html)).toEqual(["Premiers pas avec l’IA en entreprise : le guide"]);
    expect(html).toContain("data-en-bref");
    expect(html).toContain("Dans ce guide");
    expect(html).toContain("Insee Première");
    expect(html).toContain("Commencer petit.");
    expect(html).toContain(
      "Guide rédigé avec l’aide d’une IA générative, puis contrôlé avant publication.",
    );
    expect(html).toContain('href="/fr/guides/precedent"');
    expect(html).toContain('"@type":"Article"');
    expect(html).not.toContain("/fr/fr/");
    // Deux boutons, jamais sur le même écran : la carte d'action en colonne et le dernier écran.
    expect((html.match(/Réserver un appel/g) ?? []).length).toBe(2);
    expect((html.match(/class="ac-action"/g) ?? []).length).toBe(1);
    expect(html).not.toContain('class="ac-action ac-action--milieu"');
    expect(trouverInterdits(texte(html))).toEqual([]);
    vi.unstubAllEnvs();
  });
  it("guide en étapes : le HowTo, une liste numérotée, un lien de sommaire par étape", async () => {
    const { CorpsGuide2027 } = await import(`@/app/[locale]/guides/[slug]/_v2027/Corps`);
    const g = {
      ...guide(2),
      body: "Étape 1 : Choisir\nUne tâche.\nÉtape 2 : Vérifier\nComparer.",
      tier: "tier_1_indexable" as const,
      steps: [
        { position: 1, name: "Choisir", text: "Une tâche." },
        { position: 2, name: "Vérifier", text: "Comparer." },
      ],
      hasStructuredSteps: true,
      faqItems: [],
      citations: [],
      keyTakeaway: null,
      expertQuote: null,
    };
    const html = renderToStaticMarkup(await CorpsGuide2027({ guide: g as never, slug: g.slug }));
    expect(html).toContain('class="gg-etapes"');
    expect(html).toContain('href="#step-2"');
    expect(html).toContain('"@type":"HowTo"');
    expect(h1(html)).toHaveLength(1);
  });
});

describe("guide : protections reprises de l'ancien gabarit", () => {
  const PHOTO = "https://images.unsplash.com/photo-1523?ixid=1&w=1080&auto=format";
  const rendu = async (extra: Record<string, unknown>) => {
    const { CorpsGuide2027 } = await import(`@/app/[locale]/guides/[slug]/_v2027/Corps`);
    const g = {
      slug: "guide-1",
      title: "Guide numéro 1 : un titre",
      excerpt: "Un extrait du guide.",
      publishedAt: new Date("2026-11-10T09:00:00Z"),
      updatedAt: new Date("2026-11-10T09:00:00Z"),
      readingTimeMinutes: 6,
      featuredImage: null,
      featuredImageAlt: null,
      photographerName: null,
      photographerUrl: null,
      body: "<h2>Choisir</h2><p>Une tâche.</p>",
      tier: "tier_1_indexable" as const,
      steps: [],
      hasStructuredSteps: false,
      faqItems: [],
      citations: [],
      keyTakeaway: null,
      expertQuote: null,
      ...extra,
    };
    return renderToStaticMarkup(await CorpsGuide2027({ guide: g as never, slug: g.slug }));
  };

  it("signé par Williams Jullin, avec le lien vers sa fiche", async () => {
    const html = await rendu({});
    expect(html).toContain('href="/fr/equipe/williams"');
    expect(html).toContain("Williams Jullin");
    expect(html).not.toMatch(/manon|plume ia/i);
  });

  it("« Mis à jour le » une seule fois, et seulement si le jour suit la publication", async () => {
    const publishedAt = new Date("2026-11-10T09:00:00Z");
    const maj = await rendu({ publishedAt, updatedAt: new Date("2026-12-15T09:00:00Z") });
    expect((maj.match(/Mis à jour le/g) ?? []).length).toBe(1);
    const meme = await rendu({ publishedAt, updatedAt: new Date("2026-11-10T18:00:00Z") });
    expect(meme).not.toContain("Mis à jour le");
  });

  it("photo Unsplash sans crédit : jamais montrée ; créditée : montrée avec son auteur", async () => {
    const sans = await rendu({ featuredImage: PHOTO });
    expect(sans).not.toContain("images.unsplash.com");
    expect(sans).toContain("/api/og/article/");
    const avec = await rendu({
      featuredImage: PHOTO,
      photographerName: "Jane Doe",
      photographerUrl: "https://unsplash.com/@jane",
    });
    expect(avec).toContain("images.unsplash.com");
    expect(avec).toContain("Jane Doe");
  });

  it("un seul FAQPage, même quand le corps porte déjà la question", async () => {
    const html = await rendu({
      body: "<h2>FAQ</h2><h3>Par où commencer ?</h3><p>Par une tâche répétitive précise.</p>",
      faqItems: [{ question: "Par où commencer ?", answer: "Par une tâche répétitive précise." }],
    });
    expect((html.match(/"@type":"FAQPage"/g) ?? []).length).toBe(1);
  });

  it("tableaux défilants : région nommée, atteignable au clavier, et la feuille chargée les fait défiler", async () => {
    const html = await rendu({ body: "<table><tbody><tr><td>1</td></tr></tbody></table>" });
    expect(html).toMatch(
      /class="ac-art">(?:<div>)?<div class="table-scroll" role="region" tabindex="0" aria-labelledby="[^"]+"><table/,
    );
    expect(html).toContain("/refonte/pages/actualites-connaissances.css");
    expect(lire("public/refonte/pages/actualites-connaissances.css")).toMatch(
      /\.p27 \.ac-art table \{[^}]*overflow-x: auto;/,
    );
  });

  it("boutons de partage lisibles : texte foncé souligné, sans fond au survol", async () => {
    const html = await rendu({});
    expect(html).toContain('class="p27-partage"');
    const socle = lire("public/refonte/socle-2027.css");
    expect(socle).toMatch(
      /\.p27 \.p27-partage a \{[^}]*color: var\(--color-terracotta-deep\);[^}]*text-decoration: underline;/,
    );
    expect(socle).not.toMatch(/\.p27-partage a:hover[^{]*\{[^}]*background/);
  });
});

describe("feuille de la famille", () => {
  const brut = lire("public/refonte/pages/galerie-guides-stack.css");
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
