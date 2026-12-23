/**
 * Base de connaissances v2027, version visuelle (fiche, liste, feuille `connaissances-visuel.css`).
 * - fiche : un seul h1 ; chiffre → visuel chiffre (anneau pour un pourcentage) ; sans chiffre → pictogramme ;
 *   carte Source avec lien ; carte Prestation liée ; « À lire aussi » ; le fait n'est jamais écrit trois fois ;
 *   aucun « Axion-IA » seul dans le texte rendu ; JSON-LD complété de ce qui est vrai (about, isBasedOn) ;
 * - liste : rubriques = ancres existantes ; aucune tuile dont le texte finit au milieu d'un mot ; titre et résumé
 *   jamais redondants ; chaque fiche liée une fois ;
 * - feuille : sans hex, sous `.p27`, texte de 16 px au moins, mouvement sous `prefers-reduced-motion`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { ALL_KB_FACTS } from "../../../prisma/seeds/content-gen/seed-kb-facts";
import { resolvePriceTokens } from "@/content/pricing-tokens";
import { phrasesDuFait, texteAffichable } from "@/lib/knowledge/visuel-fiche";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => [
    {
      slug: "un-article",
      title: "Un article du blog",
      excerpt: "Un extrait qui finit au milieu d'un mot coup",
      category: null,
      publishedAt: "12 déc. 2026",
      readingTime: "4 min",
      source: "db",
      type: "blog",
    },
  ],
  segmentForArticleType: (t: string) => (t === "news" ? "actualites" : t),
}));
vi.mock("@/lib/knowledge/readers", () => ({ getServiceForEntrySlug: async () => "audit" }));
vi.mock("@/lib/knowledge/related-entries", () => ({
  findRelatedKbEntries: async () => [
    {
      slug: "kb-fact-roi-ia-001-fr",
      title:
        "En 2025, 18 % des entreprises de 10 salariés ou plus utilisent l’IA, selon l’enquête annuelle de l’Insee sur le numér…",
      excerpt:
        "En 2025, 18 % des entreprises de 10 salariés ou plus utilisent l’IA, selon l’enquête annuelle de l’Insee sur le numérique. Le taux gagne plusieurs points en un an, et il reste très inégal selon la taille de l’entre",
      type: "industry_use_case",
    },
    { slug: "fiche-b", title: "Fiche B", excerpt: "Résumé de la fiche B.", type: "comparison" },
  ],
}));

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");

const sansScripts = (html: string) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ");
const texte = (html: string) =>
  sansScripts(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[\s\u00a0\u202f]+/g, " ");
const occurrences = (foin: string, aiguille: string) => foin.split(aiguille).length - 1;
/** Texte de la page hors fil d'Ariane (une ligne de navigation, pas un bloc de contenu). */
const texteHorsFil = (html: string) =>
  texte(html.replace(/<nav class="p27-fil"[\s\S]*?<\/nav>/g, " "));
const jsonLd = (html: string) =>
  [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("");

/** Corps écrit par l'import : le fait, puis sa source. */
const corpsImport = (fait: string, nom: string, url: string) =>
  `<p>${fait}</p><p><em>Source : <a href="${url}" rel="noopener noreferrer">${nom}</a></em></p>`;

function entree(
  slug: string,
  fait: string,
  source = { nom: "Insee Première", url: "https://www.insee.fr/fr/statistiques/9025878" },
) {
  return {
    slug,
    title: fait.slice(0, 120).replace(/[.…]$/, "") + "…",
    excerpt: fait.slice(0, 300),
    body: corpsImport(fait, source.nom, source.url),
    type: "industry_use_case",
    publishedAt: new Date("2026-11-08T00:00:00Z"),
    updatedAt: new Date("2026-11-08T00:00:00Z"),
    readingTime: 1,
    wordCount: 60,
    metaTitle: null,
    metaDescription: null,
  };
}

async function rendreFiche(entry: ReturnType<typeof entree>): Promise<string> {
  const { CorpsConnaissance2027 } = await import(
    `@/app/[locale]/connaissances/[slug]/_v2027/CorpsFiche`
  );
  return renderToStaticMarkup(await CorpsConnaissance2027({ entry: entry as never }));
}

const FAIT_CHIFFRE =
  "En 2025, 18 % des entreprises de 10 salariés ou plus utilisent au moins une technologie d'IA. Le taux gagne plusieurs points en un an. Il reste très inégal selon la taille de l'entreprise. Axion-IA suit ce chiffre chaque année.";
const FAIT_SANS_CHIFFRE =
  "L'AI Act classe les systèmes d'IA selon leur niveau de risque et fixe des obligations pour chacun.";

describe("fiche : rendu visuel", () => {
  it("avec chiffre : un h1 entier, visuel chiffre et anneau à la valeur réelle, légende d'origine", async () => {
    const html = await rendreFiche(entree("kb-fact-roi-ia-001-fr", FAIT_CHIFFRE));
    const h1 = html.match(/<h1[\s\S]*?<\/h1>/g) ?? [];
    expect(h1).toHaveLength(1);
    // Première phrase ENTIÈRE du fait, sans « … ».
    expect(texte(h1[0] ?? "").trim()).toBe(
      "En 2025, 18 % des entreprises de 10 salariés ou plus utilisent au moins une technologie d'IA",
    );
    expect(html).toContain('class="kv-id-v kv-id-v--chiffre"');
    expect(html).toMatch(/<p class="kv-id-nb" aria-hidden="true">18 %<\/p>/);
    expect(html).toMatch(
      /role="img" aria-label="Chiffre de la fiche : 18 %\. Source : Insee Première"/,
    );
    // Anneau : 18 % du tour (rayon 52), jamais plus.
    const tour = 2 * Math.PI * 52;
    expect(html).toContain(`stroke-dasharray="${(0.18 * tour).toFixed(2)} ${tour.toFixed(2)}"`);
    expect(html).not.toContain('class="kv-id-v kv-id-v--picto"');
    expect(html).toContain('class="kv-id kv-t--chiffre"');
  });

  it("sans chiffre : grand pictogramme de la famille, décoratif, pas de chiffre", async () => {
    const html = sansScripts(
      await rendreFiche(
        entree("kb-fact-ai-act-002-fr", FAIT_SANS_CHIFFRE, {
          nom: "EUR-Lex — Règlement UE 2024/1689",
          url: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32024R1689",
        }),
      ),
    );
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('<div class="kv-id-v kv-id-v--picto" aria-hidden="true">');
    expect(html).not.toContain('class="kv-id-nb');
    expect(html).not.toContain("kv-anneau-part");
    expect(html).toContain('class="kv-id kv-t--reglement"');
    // Carte d'identité : famille, source, date de vérification (celle du fait).
    const dl = html.match(/<dl class="kv-id-dl">[\s\S]*?<\/dl>/)?.[0] ?? "";
    expect(texte(dl)).toContain("Famille Règlement");
    expect(texte(dl)).toContain("Source EUR-Lex");
    expect(dl).toMatch(
      /<dt>Vérifiée le<\/dt><dd><time dateTime="2026-11-08T00:00:00.000Z">8 novembre 2026<\/time>/i,
    );
  });

  it("carte Source : nom, domaine, lien externe en noopener noreferrer ; carte Prestation liée ; « À lire aussi »", async () => {
    const html = await rendreFiche(entree("kb-fact-roi-ia-001-fr", FAIT_CHIFFRE));
    const source = html.match(/<section class="kv-carte kv-src"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(source).toContain("Insee Première");
    expect(source).toMatch(
      /<a class="kv-src-a" href="https:\/\/www\.insee\.fr\/fr\/statistiques\/9025878" target="_blank" rel="noopener noreferrer">insee\.fr/,
    );
    expect(texte(source)).toContain("Vérifiée le 8 novembre 2026");
    const presta = html.match(/<section class="kv-carte kv-presta"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(texte(presta)).toContain("Prestation liée");
    expect(presta).toContain('href="/fr/audit"');
    expect(texte(presta)).toContain("Sur devis, après un échange.");
    // Articles connexes : lien avec préfixe de langue, extrait sans demi-mot, ItemList.
    expect(html).toContain('href="/fr/blog/un-article"');
    expect(texte(html)).toContain("Un extrait qui finit au milieu d'un mot…");
    expect(texte(html)).not.toContain("mot coup");
    expect(jsonLd(html)).toContain('"name":"À lire aussi"');
    // Fiches liées : tuile à grand chiffre, un seul texte quand le résumé répète le titre.
    const liees = html.match(/<section id="lies"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(liees).toContain('<p class="kv-nb">18 %</p>');
    expect(liees).toContain('href="/fr/connaissances/fiche-b"');
    expect(occurrences(texte(liees), "En 2025, 18 % des entreprises de 10 salariés")).toBe(1);
    expect(texte(liees)).not.toMatch(/numér…|l’entre\b(?!prise)/);
  });

  it("le fait n'est jamais écrit trois fois ; « En bref » et points clés se partagent les phrases d'origine", async () => {
    const html = await rendreFiche(entree("kb-fact-roi-ia-001-fr", FAIT_CHIFFRE));
    const visible = texteHorsFil(html);
    const phrases = phrasesDuFait(texteAffichable(FAIT_CHIFFRE));
    expect(phrases).toHaveLength(4);
    // Chaque phrase du fait est présente, et aucune plus de deux fois (titre ou légende + corps).
    for (const p of phrases) {
      const n = occurrences(visible, p.replace(/\.$/, ""));
      expect(n, p).toBeGreaterThanOrEqual(1);
      expect(n, p).toBeLessThanOrEqual(2);
    }
    // « En bref » : 2 phrases d'origine, marquées pour les assistants ; points clés : les 2 suivantes.
    const bref = html.match(/<p data-en-bref="true" data-aeo="answer">([^<]*)<\/p>/)?.[1] ?? "";
    expect(bref.replace(/&#x27;/g, "'").replace(/\u00a0/g, " ")).toBe(
      `${phrases[0]} ${phrases[1]}`,
    );
    const points = html.match(/<section class="kv-pts"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(points.match(/<li>/g)).toHaveLength(2);
    expect(texte(points)).toContain(phrases[3]);
    expect(texte(points)).not.toContain(phrases[0]);
    // Le paragraphe brut de l'import n'est pas rendu une fois de plus.
    expect(html).not.toContain('class="ac-art"');
  });

  it("fait d'une seule phrase : pas de points clés, « En bref » = le paragraphe d'origine, deux fois au plus", async () => {
    const html = await rendreFiche(entree("kb-fact-ai-act-002-fr", FAIT_SANS_CHIFFRE));
    expect(html).not.toContain('class="kv-pts"');
    expect(html.match(/data-en-bref="true"/g)).toHaveLength(1);
    // Titre de page + paragraphe d'origine (« En bref ») : deux fois, jamais trois.
    expect(occurrences(texteHorsFil(html), FAIT_SANS_CHIFFRE.replace(/\.$/, ""))).toBe(2);
    // Fil d'Ariane : le titre raccourci sur une ligne, jamais un demi-mot.
    expect(html).toMatch(/<li aria-current="page">L&#x27;AI Act classe[^<]*<\/li>/);
  });

  it("aucun « Axion-IA » seul dans le texte rendu ni dans le JSON-LD ; l'adresse de la source ne change pas", async () => {
    const html = await rendreFiche(
      entree(
        "kb-fact-form-008-fr",
        "Les formations Axion-IA ciblent les tâches du quotidien. Axion-IA mesure le gain avec le client. Rien n'est promis à l'avance.",
        {
          nom: "Axion-IA — Catalogue",
          url: "https://example.org/Axion-IA/catalogue",
        },
      ),
    );
    expect(texte(html)).not.toMatch(/Axion-IA(?!\.com)/);
    // JSON-LD de la fiche (Article, fil d'Ariane, liste « À lire aussi »). Le nœud Person vient de `src/lib/seo/**`
    // (autre équipe, hors de ce lot) : il n'est pas contrôlé ici.
    const noeuds = [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)]
      .flatMap((m) => {
        const d = JSON.parse(m[1] ?? "{}") as { "@graph"?: Array<Record<string, unknown>> };
        return d["@graph"] ?? [d as Record<string, unknown>];
      })
      .filter((n) => n["@type"] !== "Person");
    expect(noeuds.map((n) => n["@type"])).toEqual(
      expect.arrayContaining(["Article", "BreadcrumbList", "ItemList"]),
    );
    expect(JSON.stringify(noeuds).replace(/https?:\/\/[^"]+/g, "")).not.toMatch(
      /Axion-IA(?!\.com)/,
    );
    expect(html).toContain('href="https://example.org/Axion-IA/catalogue"');
  });

  it("JSON-LD : Article complété de ce qui est vrai (about, isBasedOn, citation, dates, langue), headline ≤ 110", async () => {
    const html = await rendreFiche(entree("kb-fact-roi-ia-001-fr", FAIT_CHIFFRE));
    const blocs = [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
      (m) => {
        const d = JSON.parse(m[1] ?? "{}") as { "@graph"?: Array<Record<string, unknown>> };
        return d["@graph"] ?? [d as Record<string, unknown>];
      },
    );
    const article = blocs.find((n) => n["@type"] === "Article") as Record<string, unknown>;
    expect(String(article["headline"]).length).toBeLessThanOrEqual(110);
    expect(article["inLanguage"]).toBe("fr-FR");
    expect(article["dateModified"]).toBe("2026-11-08T00:00:00.000Z");
    expect(article["mainEntityOfPage"]).toMatchObject({ "@type": "WebPage" });
    expect(article["about"]).toEqual({ "@type": "Thing", name: "Fiche chiffre" });
    expect(article["isBasedOn"]).toEqual([
      {
        "@type": "CreativeWork",
        name: "Insee Première",
        url: "https://www.insee.fr/fr/statistiques/9025878",
      },
    ]);
    expect(JSON.stringify(article["citation"])).toContain("insee.fr");
    expect(blocs.some((n) => n["@type"] === "BreadcrumbList")).toBe(true);
    expect(blocs.some((n) => n["@type"] === "Person")).toBe(true);
    expect(blocs.filter((n) => n["@type"] === "FAQPage")).toEqual([]);
  });

  it("HTML sémantique : article, aside, figure et figcaption, dl, time ; cibles de la signature et de la mention IA", async () => {
    const html = sansScripts(await rendreFiche(entree("kb-fact-roi-ia-001-fr", FAIT_CHIFFRE)));
    for (const balise of ["<article>", "<aside ", "<figure ", "<figcaption ", "<dl ", "<time "]) {
      expect(html, balise).toContain(balise);
    }
    expect(html).toContain('<nav class="p27-fil" aria-label="Fil d&#x27;Ariane">');
    // Signature : classe qui porte la cible de 44 px ; mention IA : lien en `ac-lien` (44 px).
    expect(html).toMatch(/<p class="ac-by kv-by">[\s\S]*?Williams Jullin<\/a>/);
    expect(html).toContain(
      '<a class="ac-lien" href="/fr/transparence">Notre transparence sur l’IA</a>',
    );
  });
});

/** 48 fiches réelles, familles mêlées, telles que l'import les écrit (titre et résumé coupés net). */
const PAS = Math.max(1, Math.floor(ALL_KB_FACTS.length / 48));
const REELLES = ALL_KB_FACTS.filter((_, i) => i % PAS === 0)
  .slice(0, 48)
  .map((f) => {
    const fait = resolvePriceTokens(f.text, "fr");
    return {
      fait,
      slug: `kb-fact-${f.id}-fr`,
      title: fait.slice(0, 120).replace(/[.…]$/, "") + "…",
      excerpt: fait.slice(0, 300),
      type: "industry_use_case",
      publishedAt: new Date(`${f.verifiedAt}T00:00:00Z`),
      readingTime: 1,
      source: f.source,
    };
  });

const motsDe = (t: string): string[] =>
  t
    .replace(/…/g, " ")
    .split(/[\s\u00a0\u202f]+/)
    .map((m) => m.replace(/^[«(["'’]+|[»)\]"'’.,;:!?]+$/gu, ""))
    .filter(Boolean);

describe("liste : rendu visuel", () => {
  async function rendreListe(page = 1): Promise<string> {
    const { CorpsConnaissances2027 } = await import(
      `@/app/[locale]/connaissances/_v2027/CorpsListe`
    );
    return renderToStaticMarkup(
      <CorpsConnaissances2027 page={page} totalPages={3} parPage={48} items={REELLES} />,
    );
  }

  it("rubriques : chaque pastille est une ancre vers une section qui existe ; les comptes sont ceux des groupes", async () => {
    expect(REELLES).toHaveLength(48);
    const html = sansScripts(await rendreListe());
    const nav = html.match(/<nav class="kv-rub"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const pastilles = [...nav.matchAll(/href="#(famille-[a-z-]+)"[\s\S]*?<b>(\d+)</g)];
    expect(pastilles.length).toBeGreaterThanOrEqual(5);
    for (const [, ancre, compte] of pastilles) {
      const groupe =
        html.match(new RegExp(`<section id="${ancre}"[\\s\\S]*?</section>`))?.[0] ?? "";
      expect(groupe, ancre).not.toBe("");
      expect(groupe.match(/<article /g)?.length, ancre).toBe(Number(compte));
      // Bandeau du groupe : pictogramme et libellé, ouvert d'emblée (contenu visible et dans le HTML).
      expect(groupe, ancre).toMatch(
        /<details open=""><summary class="kv-bandeau">[\s\S]*?<svg[\s\S]*?<h3 /,
      );
    }
    // Aucun paramètre d'adresse nouveau, aucune ancre sans cible.
    expect(nav).not.toMatch(/href="[^"#]*\?/);
  });

  it("chaque fiche est liée une seule fois ; une grande tuile en tête ; la source en pied, jamais la date", async () => {
    const html = sansScripts(await rendreListe());
    for (const f of REELLES) {
      expect(
        html.match(new RegExp(`href="/fr/connaissances/${f.slug}"`, "g")),
        f.slug,
      ).toHaveLength(1);
    }
    expect(html.match(/class="kv-tuile [^"]*kv-tuile--une"/g)).toHaveLength(1);
    expect((html.match(/<p class="kv-pied">/g) ?? []).length).toBe(48);
    const tuiles = html.match(/<article class="kv-tuile[\s\S]*?<\/article>/g) ?? [];
    expect(tuiles).toHaveLength(48);
    for (const t of tuiles) expect(t).not.toContain("<time");
    // Teintes variées : plusieurs familles sur la page.
    expect(new Set(tuiles.map((t) => /kv-t--([a-z-]+)/.exec(t)?.[1])).size).toBeGreaterThanOrEqual(
      5,
    );
  });

  it("aucune tuile dont le texte finit au milieu d'un mot ; titre et résumé jamais redondants", async () => {
    const html = sansScripts(await rendreListe());
    for (const f of REELLES) {
      const tuile =
        html.match(
          new RegExp(
            `<article class="kv-tuile[^>]*>(?:(?!</article>)[\\s\\S])*?href="/fr/connaissances/${f.slug}"[\\s\\S]*?</article>`,
          ),
        )?.[0] ?? "";
      expect(tuile, f.slug).not.toBe("");
      const lien = texte(tuile.match(/<h[34] class="kv-tt">([\s\S]*?)<\/h[34]>/)?.[1] ?? "").trim();
      const connus = new Set(motsDe(texteAffichable(f.fait)));
      const inconnus = motsDe(lien).filter((m) => !connus.has(m));
      expect(inconnus, `${f.slug} : ${lien}`).toEqual([]);
      expect(lien.length, f.slug).toBeLessThanOrEqual(150);
      expect(lien, f.slug).toMatch(/[.?!…»)]$/u);
      // Le résumé commence comme le titre : un seul texte, pas de second paragraphe.
      expect(tuile, f.slug).not.toContain('class="kv-chapo"');
      expect(texte(tuile), f.slug).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });

  it("titre et résumé différents : les deux sont affichés, le résumé coupé au mot", async () => {
    const { TuileFiche } = await import(`@/app/[locale]/connaissances/_v2027/visuel`);
    const html = renderToStaticMarkup(
      <TuileFiche
        f={{
          slug: "un-guide",
          title: "Choisir un premier cas d'usage",
          excerpt:
            "Partez d'une tâche répétée chaque semaine, mesurable, et sans donnée sensible au dép",
          type: "guide",
          source: "Insee — enquête TIC",
        }}
      />,
    );
    expect(html).toContain(">Choisir un premier cas d&#x27;usage</a>");
    expect(html).toContain(
      '<p class="kv-chapo">Partez d&#x27;une tâche répétée chaque semaine, mesurable, et sans donnée sensible…</p>',
    );
    expect(html).toContain('<p class="kv-pied"><span>Source</span> Insee</p>');
    expect(html).toContain('<span class="kv-fam">Guide</span>');
  });

  it("JSON-LD : CollectionPage et ItemList gardés, noms = titres affichables (aucun titre coupé au milieu d'un mot)", async () => {
    const html = await rendreListe();
    const ld = jsonLd(html);
    expect(ld).toContain('"@type":"CollectionPage"');
    expect(ld).toContain('"@type":"ItemList"');
    expect(ld).toContain('"position":1,');
    const blocs = [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
      (m) => {
        const d = JSON.parse(m[1] ?? "{}") as { "@graph"?: Array<Record<string, unknown>> };
        return d["@graph"] ?? [d as Record<string, unknown>];
      },
    );
    const liste = blocs.find((n) => n["@type"] === "ItemList") as {
      itemListElement: Array<{ name: string; position: number }>;
    };
    const noms = liste.itemListElement.map((e) => e.name);
    expect(liste.itemListElement.map((e) => e.position)).toEqual(REELLES.map((_, i) => i + 1));
    expect(noms).toHaveLength(48);
    noms.forEach((nom, i) => {
      const f = REELLES[i]!;
      const connus = new Set(motsDe(texteAffichable(f.fait)));
      expect(
        motsDe(nom).filter((m) => !connus.has(m)),
        `${f.slug} : ${nom}`,
      ).toEqual([]);
    });
    // FAQ : réponses dans la page, autant que de questions au FAQPage.
    expect((ld.match(/"@type":"Question"/g) ?? []).length).toBe(4);
  });
});

describe("balises de la fiche", () => {
  it("generateMetadata passe par titreCourt et descriptionCourte ; canonique, robots et alternate inchangés", () => {
    const page = lire("src/app/[locale]/connaissances/[slug]/page.tsx");
    expect(page).toMatch(/title: texteAffichable\(titreCourt\(titreSource\)\)/);
    expect(page).toMatch(/description: texteAffichable\(\s*descriptionCourte\(/);
    expect(page).toContain(
      "alternates: { fr: `/connaissances/${slug}`, en: `/connaissances/${slug}` }",
    );
    expect(page).toContain('avecApercu("connaissances", meta)');
    expect(page).toContain('type="text/markdown" href={`/api/markdown/connaissances/${slug}`}');
  });
});

describe("feuille connaissances-visuel.css", () => {
  const brut = lire("public/refonte/pages/connaissances-visuel.css");
  const css = brut.replace(/\/\*[\s\S]*?\*\//g, "");
  it("aucun hex, aucun rgba", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(/i);
  });
  it("toutes les règles sont sous .p27, classes préfixées kv-", () => {
    const selecteurs = [...css.matchAll(/([^{}@]+)\{/g)]
      .map((m) => (m[1] ?? "").trim())
      .filter((s) => s && !/^(?:from|to|\d+%|media\b.*)$/.test(s))
      .flatMap((s) => s.split(","))
      .map((s) => s.trim())
      .filter(Boolean);
    expect(selecteurs.filter((s) => !s.startsWith(".p27"))).toEqual([]);
    expect(selecteurs.filter((s) => !/\.kv-/.test(s))).toEqual([]);
  });
  it("aucune taille de police sous 16 px (px ou rem)", () => {
    for (const m of css.matchAll(/font-size:\s*(?:clamp\()?(\d+(?:\.\d+)?)(px|rem)/g)) {
      const px = Number(m[1]) * (m[2] === "rem" ? 16 : 1);
      expect(px, m[0]).toBeGreaterThanOrEqual(16);
    }
  });
  it("tout mouvement est sous prefers-reduced-motion: no-preference", () => {
    const horsMedia = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
    expect(horsMedia).not.toMatch(/transition|animation/);
    expect(css).toMatch(/@media \(hover: hover\) and \(prefers-reduced-motion: no-preference\)/);
  });
  it("chaque famille a sa teinte ; poids ≤ 8 Ko gzip", () => {
    for (const cle of [
      "reglement",
      "chiffre",
      "territoire",
      "audit",
      "formation",
      "accompagnement",
      "mise-en-place",
      "site-web",
      "methode",
      "repere",
    ]) {
      expect(css, cle).toContain(`.p27 .kv-t--${cle} {`);
    }
    expect(gzipSync(brut).length).toBeLessThanOrEqual(8 * 1024);
  });
  it("les classes kv- écrites par les composants existent dans la feuille", () => {
    const sources = [
      "src/app/[locale]/connaissances/_v2027/visuel.tsx",
      "src/app/[locale]/connaissances/_v2027/CorpsListe.tsx",
      "src/app/[locale]/connaissances/[slug]/_v2027/CorpsFiche.tsx",
    ]
      .map(lire)
      .join("\n");
    const ecrites = new Set(
      [...sources.matchAll(/\bkv-[a-z0-9]+(?:-[a-z0-9]+)*(?:--[a-z0-9-]+)?/g)]
        .map((m) => m[0])
        // Assemblées à l'exécution : `kv-t--${teinte}`, `kv-tuile--${variante}`, `kv-h1--${palier}`.
        .filter((c) => !/--$/.test(c)),
    );
    const absentes = [...ecrites].filter((c) => !css.includes(`.${c}`));
    expect(absentes).toEqual([]);
  });
});
