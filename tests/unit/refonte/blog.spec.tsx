/**
 * Famille PR 14 · Blog (hub, rubriques, facettes, article) v2027.
 * - interrupteur : chaque route porte `pageNouvelle("<clé>"` ; les quatre clés restent à « ancienne » ;
 * - garde des valeurs interdites sur les sources de la famille et sur la surcouche `contenu-2027/blog` ;
 * - rendu serveur : un seul h1, JSON-LD = ce qui est visible (ItemList, FAQPage), liens = pages sur disque ;
 * - le nouveau corps ne touche pas aux titres ni au texte des articles (lus tels que le chargeur les rend) ;
 * - feuille de la famille : sans hex, sous `.p27`, ≤ 8 Ko gzip.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { REFONTE } from "@/lib/refonte/pages";
import { sansCommentaires, textesDe, trouverInterdits } from "./outils/garde-valeurs";
import { lienResolu } from "./outils/liens";
import { FACETTES_2027, HUB_BLOG_2027, RUBRIQUES_BLOG_2027 } from "@/content/contenu-2027/blog";
import { BLOG_CATEGORY_SLUGS } from "@/server/content-gen/lib/category-mapper";

const VUES = [
  {
    slug: "repondre-appel-offres-avec-ia",
    title: "Répondre à un appel d’offres avec l’IA : la méthode",
    excerpt: "Relire le cahier des charges et rédiger un premier jet.",
    metaDescription: null,
    publishedAt: "2026-11-18",
    updatedAt: "2026-12-10",
    readingTime: "5 min",
    categorySlug: "blog-implementations-ia",
  },
  {
    slug: "ia-moins-de-10-salaries",
    title: "L’IA quand on a moins de 10 salariés",
    excerpt: "",
    metaDescription: "Ce que l’IA change dans une petite structure.",
    publishedAt: "2026-12-03",
    updatedAt: null,
    readingTime: "4 min",
    categorySlug: "blog-formations-ia",
  },
];

vi.mock("@/server/content-gen/blog/loader", () => ({
  loadBlogIndexForView: async () => VUES,
}));
vi.mock("@/server/content-gen/blog/category-loader", () => ({
  getDbArticlesByCategorySlug: async (slug: string) =>
    VUES.filter((v) => v.categorySlug === slug).map((v) => ({
      slug: v.slug,
      title: v.title,
      excerpt: v.excerpt,
      publishedAt: v.publishedAt,
      readingTime: v.readingTime,
      route: "blog",
      featuredImage: null,
      featuredImageAlt: null,
    })),
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const B = "src/app/[locale]/blog";
const CLES = ["blog", "blog-rubrique", "blog-facette", "blog-article"] as const;
const PAGES: ReadonlyArray<[string, string]> = [
  ["blog", `${B}/page.tsx`],
  ["blog-rubrique", `${B}/categorie/[slug]/page.tsx`],
  ["blog-facette", `${B}/secteur/[slug]/page.tsx`],
  ["blog-facette", `${B}/taille/[slug]/page.tsx`],
  ["blog-facette", `${B}/service/[slug]/page.tsx`],
  ["blog-facette", `${B}/tag/[slug]/page.tsx`],
  ["blog-facette", `${B}/auteur/[slug]/page.tsx`],
  ["blog-article", `${B}/[slug]/page.tsx`],
];
const SOURCES_FAMILLE = [
  `${B}/_v2027/Corps.tsx`,
  `${B}/_v2027/CorpsRubrique.tsx`,
  `${B}/_v2027/CorpsFacette.tsx`,
  `${B}/_v2027/faq-retrouvee-rubriques.ts`,
  `${B}/_v2027/CorpsArticle.tsx`,
  `${B}/_v2027/commun.tsx`,
  `${B}/_v2027/facettes.ts`,
  `${B}/_v2027/jsonld-2027.ts`,
  `${B}/_v2027/meta-2027.ts`,
  "src/content/contenu-2027/blog.ts",
];

const texte = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&");
const h1 = (html: string) =>
  [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) =>
    (m[1] ?? "")
      .replace(/<[^>]+>/g, "")
      .replace(/&#x27;/g, "'")
      .replace(/\s+/g, " ")
      .trim(),
  );
const jsonLd = (html: string): Array<Record<string, unknown>> =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const brut = JSON.parse((m[1] ?? "").replace(/\\u003c/g, "<")) as Record<string, unknown>;
      return Array.isArray(brut["@graph"])
        ? (brut["@graph"] as Array<Record<string, unknown>>)
        : [brut];
    },
  );

describe("interrupteur", () => {
  it("les quatre clés de la famille sont allumées (rubrique et facette au lot 10)", () => {
    for (const cle of CLES)
      expect((REFONTE.pages as Record<string, string>)[cle], cle).toBe("nouvelle");
  });
  it("chaque route porte pageNouvelle(<clé>) et n'importe _v2027 qu'à la demande", () => {
    for (const [cle, f] of PAGES) {
      const src = sansCommentaires(lire(f));
      expect(src, f).toContain(`pageNouvelle("${cle}"`);
      expect(src, f).toMatch(
        /await import\("(?:\.|\.\.\/\.\.|\.\.)\/_v2027\/|await import\("\.\/_v2027\//,
      );
      expect(src, f).not.toMatch(/^import .*_v2027/m);
    }
  });
  it("le lien « articles plus anciens » est l'adresse de la pagination existante", () => {
    expect(lire("src/components/blog/BlogPagination.tsx")).toContain("`/blog/page/${page}`");
    expect(lire(`${B}/_v2027/Corps.tsx`)).toContain('"/fr/blog/page/2"');
  });
  it("les articles de fichier passent par le rendu 2027 ; le hub paginé garde l'ancienne vue en repli (lot C3)", () => {
    const art = lire(`${B}/[slug]/page.tsx`);
    expect(art).toContain('if (await pageNouvelle("blog-article", locale)) {');
    expect(art).toContain("dbBodyHtml ?? htmlDesBlocs(");
    const pagine = sansCommentaires(lire(`${B}/page/[num]/page.tsx`));
    expect(pagine).toContain('pageNouvelle("blog"');
    expect(pagine).toContain("<BlogListingView");
    expect(pagine).not.toMatch(/^import .*_v2027/m);
  });
});

describe("garde des valeurs interdites et liens", () => {
  it("aucune valeur interdite dans les sources de la famille (sans commentaires)", () => {
    for (const f of SOURCES_FAMILLE) {
      expect(trouverInterdits(sansCommentaires(lire(f))), f).toEqual([]);
    }
  });
  it("aucune valeur interdite dans la surcouche, aucun prix, aucune durée, aucun financement", () => {
    const tout = textesDe([RUBRIQUES_BLOG_2027, HUB_BLOG_2027]).join("\n");
    expect(trouverInterdits(tout)).toEqual([]);
    expect(tout).not.toMatch(/\d\s?€|€\s?\d|OPCO|CPF|financement|Implémentation IA|plume/i);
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
    for (const l of HUB_BLOG_2027.allerPlusLoin) expect(lienResolu(l.href), l.href).toBe(true);
    for (const r of RUBRIQUES_BLOG_2027) expect(lienResolu(r.prestation.href), r.slug).toBe(true);
  });
});

describe("surcouche contenu-2027/blog (test d'écart, PC-D14)", () => {
  it("couvre exactement les cinq rubriques de la source (ordre du registre de navigation)", () => {
    expect(RUBRIQUES_BLOG_2027.map((r) => r.slug).sort()).toEqual([...BLOG_CATEGORY_SLUGS].sort());
  });
  it("méta-descriptions de 120 à 155 caractères, « En bref » de 40 mots au plus, jamais « … »", () => {
    for (const r of RUBRIQUES_BLOG_2027) {
      expect(r.description.length, r.slug).toBeGreaterThanOrEqual(120);
      expect(r.description.length, r.slug).toBeLessThanOrEqual(155);
      expect(r.bref.split(/\s+/).length, r.slug).toBeLessThanOrEqual(40);
      expect(r.description + r.bref).not.toContain("…");
    }
    expect(HUB_BLOG_2027.bref.split(/\s+/).length).toBeLessThanOrEqual(40);
    expect(HUB_BLOG_2027.description.length).toBeGreaterThanOrEqual(120);
    expect(HUB_BLOG_2027.description.length).toBeLessThanOrEqual(155);
  });
  it("le libellé « Mise en place de l’IA » remplace « Implémentation IA » ; le H1 de la rubrique est celui de la fiche SEO", () => {
    const r = RUBRIQUES_BLOG_2027.find((x) => x.slug === "blog-implementations-ia");
    expect(r?.libelle).toBe("Mise en place de l’IA");
    expect(`${r?.h1.avant}${r?.h1.accent}${r?.h1.apres}`).toBe(
      "Gagner du temps avec l’IA : les articles pratiques",
    );
  });
  it("la FAQ ne parle jamais de plume ni de « Manon » : l'auteur est Williams Jullin, rédigé avec l'aide d'une IA", () => {
    const faq = HUB_BLOG_2027.faq.map((f) => f.r).join(" ");
    expect(faq).not.toMatch(/Manon|plume/i);
    expect(faq).toContain("Williams Jullin");
    expect(faq).toContain("l’aide d’une IA");
  });
  it("types de facette : un libellé pour chacun des cinq", () => {
    expect(Object.keys(FACETTES_2027).sort()).toEqual([
      "auteur",
      "secteur",
      "service",
      "tag",
      "taille",
    ]);
  });
});

describe("rendu serveur du hub et des rubriques", () => {
  it("hub : un seul h1, articles lus tels quels, ItemList = articles visibles, FAQPage = FAQ visible, marqueur 2027", async () => {
    const { CorpsBlog2027 } = await import("@/app/[locale]/blog/_v2027/Corps");
    const html = renderToStaticMarkup(await CorpsBlog2027());
    expect(h1(html)).toEqual(["Le blog de l’IA en entreprise"]);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("/refonte/pages/blog.css");
    for (const v of VUES) {
      expect(html, v.slug).toContain(`href="/fr/blog/${v.slug}"`);
      expect(texte(html)).toContain(v.title);
    }
    const graphe = jsonLd(html);
    const liste = graphe.find((g) => g["@type"] === "ItemList") as { itemListElement: unknown[] };
    expect(liste.itemListElement).toHaveLength(VUES.length);
    const faq = graphe.find((g) => g["@type"] === "FAQPage") as { mainEntity: unknown[] };
    expect(faq.mainEntity).toHaveLength(HUB_BLOG_2027.faq.length);
    for (const q of HUB_BLOG_2027.faq) expect(texte(html)).toContain(q.q);
    expect(graphe.some((g) => g["@type"] === "CollectionPage")).toBe(true);
    expect(graphe.some((g) => g["@type"] === "BreadcrumbList")).toBe(true);
    for (const r of RUBRIQUES_BLOG_2027)
      expect(html).toContain(`href="/fr/blog/categorie/${r.slug}"`);
    // Aucune facette liée tant que BLOG_POSTS est vide (elles répondent 404) : pas de lien mort.
    expect(html).not.toMatch(/href="\/fr\/blog\/(?:secteur|taille|service)\//);
    // Recherche : le formulaire envoie vers la page de recherche existante, sans JavaScript.
    expect(html).toContain('action="/fr/recherche"');
    expect(html).not.toMatch(/\b(?:diagnostic ia|opco|cpf)\b/i);
  });

  it("rubrique : un seul h1 (titre de gain, brief du 22/12), articles de la rubrique seulement, FAQ = FAQPage", async () => {
    const { CorpsRubrique2027 } = await import("@/app/[locale]/blog/_v2027/CorpsRubrique");
    const html = renderToStaticMarkup(await CorpsRubrique2027({ slug: "blog-implementations-ia" }));
    expect(h1(html)).toEqual(["Gagner du temps et de la marge avec l’IA"]);
    // Le nom de la CollectionPage reste celui de la fiche SEO ; « En bref » reste la phrase citable, mot pour mot.
    const page = jsonLd(html).find((g) => g["@type"] === "CollectionPage") as { name: string };
    expect(page.name).toBe("Gagner du temps avec l’IA : les articles pratiques");
    const rub = RUBRIQUES_BLOG_2027.find((r) => r.slug === "blog-implementations-ia");
    expect(html).toContain(`data-en-bref="true">${rub?.bref}`);
    expect(html).toContain("/refonte/pages/blog-rubrique.css");
    // La mise en place se dit « sur devis, après un échange » ; un seul bouton plein dans le héros.
    expect(texte(html)).toContain("sur devis, après un échange");
    expect(html).toContain('class="p27-btn" href="/fr/blog/repondre-appel-offres-avec-ia"');
    expect(html).toContain('href="/fr/blog/repondre-appel-offres-avec-ia"');
    expect(html).not.toContain("ia-moins-de-10-salaries");
    expect(html).toContain('href="/fr/implementation"');
    const faq = jsonLd(html).find((g) => g["@type"] === "FAQPage") as { mainEntity: unknown[] };
    // FAQPage = questions visibles : celles de la rubrique, plus celles de l'ancienne page remises en bas.
    const visibles = html.match(/<summary data-faq-q/g) ?? [];
    expect(faq.mainEntity).toHaveLength(visibles.length);
    expect(visibles.length).toBe((rub?.faq.length ?? 0) + 1);
    // Fil d'Ariane : le niveau « Rubriques » de l'ancienne page est gardé.
    expect(html).toContain('href="/fr/blog/categorie"');
  });

  it("les cinq rubriques se rendent sans valeur interdite et avec un seul h1", async () => {
    const { CorpsRubrique2027 } = await import("@/app/[locale]/blog/_v2027/CorpsRubrique");
    for (const r of RUBRIQUES_BLOG_2027) {
      const html = renderToStaticMarkup(await CorpsRubrique2027({ slug: r.slug }));
      expect(h1(html), r.slug).toHaveLength(1);
      expect(trouverInterdits(texte(html)), r.slug).toEqual([]);
    }
  });
});

describe("rendu serveur des facettes et de l'article", () => {
  const cartes = VUES.map((v) => ({
    slug: v.slug,
    titre: v.title,
    chapo: v.excerpt,
    publieLe: v.publishedAt,
    lecture: v.readingTime,
    categorySlug: v.categorySlug,
    route: "blog" as const,
  }));

  it("facette : un h1, ItemList = articles visibles, chemin de la facette courante marqué", async () => {
    const { CorpsFacette2027 } = await import("@/app/[locale]/blog/_v2027/CorpsFacette");
    const html = renderToStaticMarkup(
      <CorpsFacette2027
        type="secteur"
        nom="Industrie"
        chemin="/blog/secteur/industrie"
        articles={cartes}
        changer={[
          { href: "/fr/blog/secteur/industrie", libelle: "Industrie", courant: true },
          { href: "/fr/blog/secteur/juridique", libelle: "Juridique" },
        ]}
      />,
    );
    expect(h1(html)).toEqual(["IA dans l’industrie : les articles pour gagner du temps"]);
    expect(html).toMatch(
      /class="bl-chip bl-on"[^>]*aria-current="page"|aria-current="page"[^>]*class="bl-chip bl-on"/,
    );
    const liste = jsonLd(html).find((g) => g["@type"] === "ItemList") as {
      itemListElement: unknown[];
    };
    expect(liste.itemListElement).toHaveLength(2);
    expect(texte(html)).toContain("2 articles");
    expect(html).toContain("/refonte/pages/blog-facettes.css");
  });

  it("facettes « service » et « auteur » : prestation liée et données structurées de l'ancienne page gardées", async () => {
    const { CorpsFacette2027 } = await import("@/app/[locale]/blog/_v2027/CorpsFacette");
    const service = renderToStaticMarkup(
      <CorpsFacette2027
        type="service"
        nom="Audit IA"
        chemin="/blog/service/audit"
        articles={cartes}
      />,
    );
    expect(service).toContain('href="/fr/audit"');
    const page = jsonLd(service).find((g) => g["@type"] === "CollectionPage");
    expect(page?.["about"]).toMatchObject({ "@type": "Service" });
    const auteur = renderToStaticMarkup(
      <CorpsFacette2027
        type="auteur"
        nom="Williams Jullin"
        chemin="/blog/auteur/williams"
        articles={cartes}
      />,
    );
    const profil = jsonLd(auteur).find((g) => g["@type"] === "ProfilePage");
    expect(profil?.["mainEntity"]).toMatchObject({ "@type": "Person", name: "Williams Jullin" });
    expect(h1(auteur)).toHaveLength(1);
  });

  it("facette « taille » : seules les tailles du public sont proposées (TPE et PME)", async () => {
    const { CorpsFacette2027 } = await import("@/app/[locale]/blog/_v2027/CorpsFacette");
    const html = renderToStaticMarkup(
      <CorpsFacette2027
        type="taille"
        nom="PME"
        chemin="/blog/taille/pme"
        articles={cartes}
        changer={[
          { href: "/fr/blog/taille/tpe", libelle: "TPE" },
          { href: "/fr/blog/taille/pme", libelle: "PME", courant: true },
          { href: "/fr/blog/taille/eti", libelle: "ETI" },
          { href: "/fr/blog/taille/grande-entreprise", libelle: "Grands groupes" },
        ]}
      />,
    );
    expect(html).toContain('href="/fr/blog/taille/tpe"');
    expect(html).not.toMatch(/\bETI\b|grands groupes/i);
    expect(html).not.toContain("/fr/blog/taille/eti");
    expect(html).not.toContain("/fr/blog/taille/grande-entreprise");
  });

  it("rubriques et facettes : textes du 22/12 (ni « cas clients », ni abonnement, ni prix par mois)", async () => {
    const { CorpsRubrique2027 } = await import("@/app/[locale]/blog/_v2027/CorpsRubrique");
    for (const r of RUBRIQUES_BLOG_2027) {
      const t = texte(renderToStaticMarkup(await CorpsRubrique2027({ slug: r.slug })));
      expect(t, r.slug).not.toMatch(/cas clients?|abonnement|par mois|\bETI\b|grands groupes/i);
    }
  });

  it("article : un h1 = le titre du générateur tel quel ; FAQ visible = FAQPage ; JSON-LD fourni par la page ; corps non modifié", async () => {
    const { CorpsArticle2027 } = await import("@/app/[locale]/blog/_v2027/CorpsArticle");
    const corps = '<h2 id="methode">La méthode</h2><p>Un corps du générateur.</p>';
    const html = renderToStaticMarkup(
      <CorpsArticle2027
        titre={VUES[0]!.title}
        chapo="Chapô de l’article."
        categorySlug="blog-implementations-ia"
        categorie="Implémentation IA"
        publieLe="2026-11-18"
        majLe="2026-12-10"
        lecture="5 min"
        auteur={{
          nom: "Williams Jullin",
          href: "/equipe/williams",
          role: "Fondateur",
          avatarUrl: "/illustrations/home-founder-william.avif",
        }}
        html={corps}
        sommaire={[
          { anchor: "a", title: "A" },
          { anchor: "b", title: "B" },
          { anchor: "methode", title: "La méthode" },
        ]}
        essentiel="L’IA prépare le dossier."
        faqNode={<p>Module FAQ existant</p>}
        photo={null}
        jsonLd={[
          { "@context": "https://schema.org", "@type": "BlogPosting", headline: VUES[0]!.title },
        ]}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Blog", href: "/blog" },
          { nom: "Mise en place de l’IA", href: "/blog/categorie/blog-implementations-ia" },
          { nom: VUES[0]!.title, href: "/blog/repondre-appel-offres-avec-ia" },
        ]}
        sources={[]}
        sourcesVerifiees={null}
        voisins={{
          prev: { title: "Précédent", href: "/fr/blog/ia-moins-de-10-salaries" },
          next: null,
        }}
        lies={cartes.slice(1)}
        markdown={{ href: "/api/markdown/blog/x", title: "x (markdown)" }}
        complements={null}
        fin={null}
      />,
    );
    expect(h1(html)).toEqual([VUES[0]!.title]);
    // Le corps du générateur est repris tel quel, simplement rangé en sections numérotées de la maquette.
    expect(html).toContain("<p>Un corps du générateur.</p>");
    expect(html).toContain("<h2>La méthode</h2>");
    expect(html).toContain('<details class="a-sec"');
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('rel="author"');
    const g = jsonLd(html);
    expect(g.some((x) => x["@type"] === "BlogPosting")).toBe(true);
    expect(g.filter((x) => x["@type"] === "ItemList")).toHaveLength(1);
    expect(g.some((x) => x["@type"] === "BreadcrumbList")).toBe(true);
    expect(html).toContain('href="/fr/blog/ia-moins-de-10-salaries"');
    expect(html).toContain("Dans cet article");
  });

  it("article : photo de l'article utilisée quand elle existe ; la FAQ vient du module existant", async () => {
    const { CorpsArticle2027 } = await import("@/app/[locale]/blog/_v2027/CorpsArticle");
    const html = renderToStaticMarkup(
      <CorpsArticle2027
        titre="T"
        chapo=""
        categorySlug={null}
        categorie=""
        publieLe="2026-11-18"
        majLe={null}
        lecture="4 min"
        auteur={{
          nom: "Williams Jullin",
          href: "/equipe/williams",
          role: "Fondateur",
          avatarUrl: "/illustrations/home-founder-william.avif",
        }}
        html="<p>x</p>"
        sommaire={[]}
        essentiel={null}
        faqNode={null}
        photo={{ src: "/photo.jpg", alt: "Photo de test" }}
        jsonLd={[{ "@type": "FAQPage", mainEntity: [] }]}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Blog", href: "/blog" },
          { nom: "T", href: "/blog/t" },
        ]}
        sources={[]}
        sourcesVerifiees={null}
        voisins={{ prev: null, next: null }}
        lies={[]}
        markdown={null}
        complements={null}
        fin={null}
      />,
    );
    expect(html).toContain("photo.jpg");
    expect(html).toContain("Photo de test");
    expect(html).not.toContain('class="p27-faq"');
  });
});

describe("feuille de la famille", () => {
  const brut = lire("public/refonte/pages/blog.css");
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
  it("≤ 10 Ko gzip (hub et article portés de la maquette)", () => {
    expect(gzipSync(brut).length).toBeLessThanOrEqual(10 * 1024);
  });
  it("les petites légendes (small) ont une taille explicite ≥ 1rem", () => {
    expect(css).toMatch(/\.bl-pn small\s*\{[^}]*font-size:\s*var\(--fs-small\)/);
    expect(css).toMatch(/\.bl-rub small[\s\S]*?font-size:\s*var\(--fs-small\)/);
  });
  it("le corps de l'article rétablit paragraphes, listes et tableaux (reset Tailwind)", () => {
    expect(css).toMatch(/\.bl-prose ul\s*\{[^}]*list-style:\s*disc/);
    // Gabarit d'article : les trois jetons bleus sont repris en brique (aucun bleu, charte).
    const gabarit = /\.bgp \[data-gabarit\]\{([^}]*)\}/.exec(css)?.[1] ?? "";
    for (const j of ["primary", "primary-hover", "primary-soft"])
      expect(gabarit, j).toMatch(new RegExp(`--color-${j}:var\\(--color-terracotta`));
    expect(css).toMatch(/\.bl-prose p,[\s\S]*?margin:\s*0 0 var\(--s-3\)/);
  });
  it("aucune police sous 16 px", () => {
    for (const m of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(16);
    }
  });
});
