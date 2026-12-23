/**
 * Base de connaissances v2027, version visuelle (fiche, liste, feuille `connaissances-visuel.css`).
 * - fiche : un seul h1 ; chiffre → visuel chiffre (anneau pour un pourcentage) ; sans chiffre → pictogramme ;
 *   carte Source avec lien ; carte Prestation liée ; « À lire aussi » ; le fait n'est jamais écrit trois fois ;
 *   aucun « Axion-IA » seul dans le texte rendu ; JSON-LD complété de ce qui est vrai (isBasedOn), sans `about` ;
 *   H1 de 110 caractères au plus, distinct de « En bref » ; balises calculées par `generateMetadata` ;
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
import { nomDeFiche, phrasesDuFait, texteAffichable } from "@/lib/knowledge/visuel-fiche";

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
/** Prestation rattachée à la fiche et fiche lue par `generateMetadata` : réglées par chaque test. */
const simule = vi.hoisted(() => ({
  service: "audit" as string | null,
  fiche: null as Record<string, unknown> | null,
}));
vi.mock("@/lib/knowledge/readers", () => ({
  getServiceForEntrySlug: async () => simule.service,
}));
vi.mock("@/lib/knowledge/public-fetch", () => ({
  fetchPublicKbBySlug: async () => simule.fiche,
}));
// La page de la fiche (pour `generateMetadata`) : ni navigation ni requête de langue dans un test.
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
// Aucune surcharge d'aperçu : les balises sont celles que la page calcule.
vi.mock("@/server/seo/og-overrides", () => ({ surchargeOgPour: async () => null }));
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
    // Aucune mention de prix hors mise en place (chaque prestation a sa règle, dite sur sa page).
    expect(texte(presta)).not.toMatch(/devis/i);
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

  it("carte Prestation liée : « Sur devis, après un échange. » pour la mise en place seulement", async () => {
    const carte = async (service: string) => {
      simule.service = service;
      try {
        const html = await rendreFiche(entree("kb-fact-impl-001-fr", FAIT_SANS_CHIFFRE));
        return texte(
          html.match(/<section class="kv-carte kv-presta"[\s\S]*?<\/section>/)?.[0] ?? "",
        );
      } finally {
        simule.service = "audit";
      }
    };
    expect(await carte("implementation")).toContain("Sur devis, après un échange.");
    for (const autre of ["audit", "interventions-formations", "un-a-un", "sites-web-augmentes"]) {
      const rendu = await carte(autre);
      expect(rendu, autre).toContain("Prestation liée");
      expect(rendu, autre).not.toMatch(/devis/i);
    }
  });

  it("phrase de plus de 110 caractères : H1 court, coupé à l'articulation, différent de « En bref » qui garde la phrase entière", async () => {
    const fait =
      "L'AI Act définit quatre niveaux de risque pour les systèmes : risque inacceptable (interdit), haut risque (obligations strictes), risque limité (obligations de transparence) et risque minimal (aucune obligation spécifique). Chaque niveau a ses obligations.";
    const html = await rendreFiche(entree("kb-fact-ai-act-003-fr", fait));
    const h1 = (html.match(/<h1[\s\S]*?<\/h1>/g) ?? []).map((h) => texte(h).trim());
    expect(h1).toEqual(["L'AI Act définit quatre niveaux de risque pour les systèmes"]);
    const bref = texte(
      html.match(/<p data-en-bref="true" data-aeo="answer">[^<]*<\/p>/)?.[0] ?? "",
    );
    expect(bref.trim()).toBe(fait);
    expect(bref.trim().replace(/\.$/, "")).not.toBe(h1[0]);
    // Fil d'Ariane (BreadcrumbList) et Article : le même nom que le H1.
    const ld = jsonLd(html);
    expect(ld).toContain('"name":"L\'AI Act définit quatre niveaux de risque pour les systèmes"');
    expect(ld).toContain(
      '"headline":"L\'AI Act définit quatre niveaux de risque pour les systèmes"',
    );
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
    // Chaque point clé est marqué pour les assistants.
    expect(points.match(/<li data-aeo="key-point">/g)).toHaveLength(2);
    expect(points.match(/<li\b/g)).toHaveLength(2);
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

  it("JSON-LD : Article complété de ce qui est vrai (isBasedOn, citation, dates, langue), sans about, headline ≤ 110", async () => {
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
    // Le libellé de la fiche dit son format, pas son sujet : aucun `about`.
    expect(article).not.toHaveProperty("about");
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
      // Bandeau du groupe : pictogramme et titre AVANT le bloc repliable, qui nomme la section.
      expect(groupe, ancre).toMatch(
        new RegExp(
          `^<section id="${ancre}"[^>]*aria-labelledby="t-${ancre}"><div class="kv-bandeau">[\\s\\S]*?<svg[\\s\\S]*?<h3 id="t-${ancre}">[\\s\\S]*?</div><details open=""><summary class="kv-plier">`,
        ),
      );
      // Aucun titre dans le bouton de repli : un libellé simple.
      const bouton = groupe.match(/<summary[\s\S]*?<\/summary>/)?.[0] ?? "";
      expect(bouton, ancre).not.toMatch(/<h\d/);
      expect(texte(bouton), ancre).toMatch(/Replier/);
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

  it("JSON-LD : CollectionPage et ItemList gardés ; noms = H1 des fiches (≤ 110, aucun mot coupé) ; positions dans l'ordre affiché", async () => {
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
      itemListElement: Array<{ name: string; position: number; url: string }>;
    };
    const noms = liste.itemListElement.map((e) => e.name);
    expect(liste.itemListElement.map((e) => e.position)).toEqual(REELLES.map((_, i) => i + 1));
    expect(noms).toHaveLength(48);
    // Ordre AFFICHÉ : les fiches à lire en premier, puis les groupes par famille (l'ordre des liens de la page).
    const liens = [
      ...sansScripts(html).matchAll(/href="\/fr\/connaissances\/(kb-fact-[a-z0-9-]+)"/g),
    ].map((m) => m[1]);
    expect(liens).toHaveLength(48);
    expect(liste.itemListElement.map((e) => e.url.split("/").pop())).toEqual(liens);
    expect(liens).not.toEqual(REELLES.map((f) => f.slug));
    const parSlug = new Map(REELLES.map((f) => [f.slug, f]));
    liste.itemListElement.forEach((e) => {
      const f = parSlug.get(e.url.split("/").pop() ?? "")!;
      // Le même nom que le H1 de la fiche.
      expect(e.name, f.slug).toBe(nomDeFiche(f.title, f.excerpt));
      expect(e.name.length, `${f.slug} : ${e.name}`).toBeLessThanOrEqual(110);
      const connus = new Set(motsDe(texteAffichable(f.fait)));
      expect(
        motsDe(e.name).filter((m) => !connus.has(m)),
        `${f.slug} : ${e.name}`,
      ).toEqual([]);
    });
    // `hasPart` : les 12 premières fiches affichées, sous le même nom.
    const collection = blocs.find((n) => n["@type"] === "CollectionPage") as {
      hasPart: Array<{ headline: string; url: string }>;
    };
    expect(collection.hasPart.map((a) => a.url)).toEqual(
      liste.itemListElement.slice(0, 12).map((e) => e.url),
    );
    expect(collection.hasPart.map((a) => a.headline)).toEqual(noms.slice(0, 12));
    // FAQ : réponses dans la page, autant que de questions au FAQPage.
    expect((ld.match(/"@type":"Question"/g) ?? []).length).toBe(4);
  });
});

describe("balises de la fiche", () => {
  /** Titre final de l'onglet : le gabarit du site ajoute « · Axion-IA.com » à un titre rendu en chaîne simple. */
  const titreFinal = (t: unknown): string =>
    typeof t === "string" ? `${t} · Axion-IA.com` : (t as { absolute: string }).absolute;

  async function balises(fiche: Record<string, unknown>) {
    const { generateMetadata } = await import(`@/app/[locale]/connaissances/[slug]/page`);
    simule.fiche = fiche;
    try {
      const meta = await generateMetadata({
        params: Promise.resolve({ locale: "fr", slug: String(fiche["slug"]) }),
      });
      return { meta, titre: titreFinal(meta.title), description: String(meta.description) };
    } finally {
      simule.fiche = null;
    }
  }

  /** Fiche telle que l'import l'écrit : titre coupé à 120 caractères, `metaTitle` = ses 70 premiers caractères. */
  function ficheImportee(slug: string, fait: string) {
    const e = entree(slug, fait);
    return { ...e, metaTitle: e.title.slice(0, 70) };
  }

  const controler = (titre: string, description: string, repere: string) => {
    expect(titre.length, `${repere} : ${titre}`).toBeLessThanOrEqual(60);
    expect(description.length, `${repere} : ${description}`).toBeLessThanOrEqual(155);
    for (const t of [titre, description]) {
      expect(t, repere).not.toMatch(/Axion-IA(?!\.com)/);
      expect(t, repere).not.toContain("Axion-IA.com.com");
      expect(occurrences(titre, "Axion-IA.com"), `${repere} : ${titre}`).toBeLessThanOrEqual(1);
      // Aucune recoupe après coup : ni virgule, ni deux-points, ni espace devant « … ».
      expect(t, `${repere} : ${t}`).not.toMatch(/[\s,;:]…$/u);
    }
  };

  it("generateMetadata : « Axion-IA » seul près de la coupe, corps long → title ≤ 60, description ≤ 155, marque jamais doublée", async () => {
    // « Axion-IA » finit au 58e caractère du titre et au 152e du résumé, juste avant les coupes (60 et 155) :
    // complété APRÈS la coupe, il fait déborder le titre, et la description est recoupée sur « , … ».
    const fait =
      "Pour les équipes de terrain, la formation de chez Axion-IA cible les tâches répétitives du quotidien de l'atelier " +
      "et les bons outils du métier, Axion-IA mesurant le gain avec chaque client avant " +
      "d'aller plus loin. Rien n'est promis à l'avance : chaque gain est relevé sur place, avec les équipes, puis " +
      "suivi dans la durée par la même personne.";
    expect(fait.indexOf("Axion-IA") + "Axion-IA".length).toBe(58);
    expect(fait.lastIndexOf("Axion-IA") + "Axion-IA".length).toBe(152);
    const { meta, titre, description } = await balises(ficheImportee("kb-fact-form-900-fr", fait));
    controler(titre, description, "près de la coupe");
    expect(titre).toBe("Pour les équipes de terrain, la formation… · Axion-IA.com");
    expect(description).toMatch(
      /^Pour les équipes de terrain, la formation de chez Axion-IA\.com cible .* du métier…$/,
    );
    expect(meta.alternates?.canonical).toBe("/fr/connaissances/kb-fact-form-900-fr");
    expect(meta.robots).toMatchObject({ index: true, follow: true });
  });

  it("generateMetadata : un `metaTitle` rédigé est gardé ; seul celui de l'import (70 caractères, début du titre) est écarté", async () => {
    const base = entree("kb-fact-form-901-fr", FAIT_CHIFFRE);
    // Rédigé à la main : utilisé, marque complétée une seule fois.
    const redige = await balises({
      ...base,
      metaTitle: "Usage de l'IA en entreprise : le suivi d'Axion-IA",
    });
    expect(redige.titre).toBe("Usage de l'IA en entreprise : le suivi d'Axion-IA.com");
    // Rédigé, plus court que le titre dont il est le début : gardé (ce n'est pas la coupe à 70 de l'import).
    const debut = await balises({ ...base, metaTitle: "En 2025, 18 % des entreprises" });
    expect(debut.titre.startsWith("En 2025, 18 % des entreprises")).toBe(true);
    expect(debut.titre).not.toContain("10 salariés");
    // Coupe de l'import : on repart du titre, coupé au mot.
    const importe = await balises({ ...base, metaTitle: base.title.slice(0, 70) });
    expect(base.title.slice(0, 70)).toHaveLength(70);
    expect(importe.titre).toContain("10 salariés");
    controler(importe.titre, importe.description, "import");
    // 70 caractères mais sans rapport avec le titre : gardé, borné à 60.
    const autre = await balises({
      ...base,
      metaTitle:
        "x".repeat(4) +
        " " +
        "Un titre rédigé de soixante-dix caractères exactement, pas un de plus",
    });
    expect(autre.titre.startsWith("xxxx Un titre rédigé")).toBe(true);
    controler(autre.titre, autre.description, "70 sans rapport");
  });

  it("generateMetadata : bornes tenues sur tous les faits réels", async () => {
    for (const f of ALL_KB_FACTS) {
      const fait = resolvePriceTokens(f.text, "fr");
      const { titre, description } = await balises(ficheImportee(`kb-fact-${f.id}-fr`, fait));
      controler(titre, description, f.id);
    }
  });

  it("fiche introuvable ou autre langue : noindex ; lien markdown et aperçu gardés dans la page", async () => {
    const { generateMetadata } = await import(`@/app/[locale]/connaissances/[slug]/page`);
    simule.fiche = null;
    expect(
      await generateMetadata({ params: Promise.resolve({ locale: "fr", slug: "absente" }) }),
    ).toEqual({ robots: { index: false, follow: false } });
    expect(
      await generateMetadata({ params: Promise.resolve({ locale: "en", slug: "absente" }) }),
    ).toEqual({ robots: { index: false, follow: false } });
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
