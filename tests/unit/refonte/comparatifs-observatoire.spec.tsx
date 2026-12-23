/**
 * Famille PR « comparatifs + observatoire » (v2027).
 * - interrupteur : trois clés (`comparatifs`, `comparatif-fiche`, `observatoire`) à « ancienne », `page.tsx` n'importe `_v2027` qu'à la demande ;
 * - garde des valeurs interdites, aucun prix ni montant, aucun lien mort ;
 * - rendu serveur : un seul h1, FAQ visible = FAQPage, fil d'Ariane, Dataset ; aucune part affichée sans réponse réelle ;
 * - surcouche `contenu-2027` : test d'écart (slugs, titres de métadonnées inchangés) ;
 * - feuille de la famille : sans hex, sous `.p27`, ≤ 8 Ko gzip.
 * Tableau SEO ancien / nouveau : `TABLEAU_SEO_SORTIE=tableau.md pnpm vitest run tests/unit/refonte/comparatifs-observatoire.spec.tsx`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

/** La feuille de la page est écrite dans le HTML (`<style>`) : ses sélecteurs ne sont pas du balisage. */
const sansFeuille = (html: string): string => html.replace(/<style[\s\S]*?<\/style>/g, "");

import { REFONTE } from "@/lib/refonte/pages";
import { COMPARISONS } from "@/content/comparaisons";
import { sansCommentaires, trouverInterdits } from "./outils/garde-valeurs";
import { lienResolu } from "./outils/liens";

const etat = vi.hoisted(() => ({ reelles: 0, demonstration: 0, appels: [] as unknown[] }));

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string, v?: { count?: number }) =>
    v?.count !== undefined ? `${cle}:${v.count}` : cle,
}));
vi.mock("@/server/observatoire/snapshot", () => ({
  readLatestSnapshot: async () => ({
    totalResponses: 120,
    generatedAt: "2026-12-10T00:00:00.000Z",
    filter: { companySize: null, sector: null, region: null },
    distributions: { companySize: [{ value: "PME", count: 60, pct: 50 }] },
    insights: {
      competitors_use_ai: 61,
      no_formal_strategy: 42,
      rgpd_concern: 55,
      investment_intent: 37,
    },
    segments: {
      companySize: [
        { value: "PME", total: 60, insights: {}, maturity: {}, maturityScore: 44.4 },
        { value: "TPE", total: 40, insights: {}, maturity: {}, maturityScore: 31 },
      ],
      sector: [{ value: "it-numerique", total: 50, insights: {}, maturity: {}, maturityScore: 70 }],
      region: [
        { value: "auvergne-rhone-alpes", total: 30, insights: {}, maturity: {}, maturityScore: 52 },
      ],
    },
  }),
  readSnapshotHistory: async () => [
    {
      computedAt: "2026-11-01T00:00:00.000Z",
      totalResponses: 80,
      insights: { competitors_use_ai: 50 },
    },
    {
      computedAt: "2026-12-01T00:00:00.000Z",
      totalResponses: 120,
      insights: { competitors_use_ai: 61 },
    },
  ],
  aggregateBarometer: async (f: unknown) => {
    etat.appels.push(f);
    return {
      totalResponses: 90,
      generatedAt: "2026-12-10T00:00:00.000Z",
      filter: { companySize: null, sector: null, region: null },
      distributions: {},
      insights: {
        competitors_use_ai: 61,
        no_formal_strategy: 42,
        rgpd_concern: 55,
        investment_intent: 37,
      },
    };
  },
  emptySnapshotPayload: () => null,
  countRealResponses: async () => etat.reelles,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { barometerResponse: { count: async () => etat.demonstration } },
}));
vi.mock("@/server/observatoire/analysis", () => ({ readLatestAnalysis: async () => null }));

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const A = "src/app/[locale]";
const PAGES: ReadonlyArray<[string, string]> = [
  ["comparatifs", `${A}/comparaisons/page.tsx`],
  ["comparatif-fiche", `${A}/comparaisons/[slug]/page.tsx`],
  ["observatoire", `${A}/observatoire-ia/page.tsx`],
];
const SOURCES_FAMILLE = [
  `${A}/comparaisons/_v2027/Corps.tsx`,
  `${A}/comparaisons/_v2027/commun.tsx`,
  `${A}/comparaisons/_v2027/contenu-2027.ts`,
  `${A}/comparaisons/_v2027/jsonld-2027.ts`,
  `${A}/comparaisons/_v2027/meta-2027.ts`,
  `${A}/comparaisons/_v2027/visuels/Visuels.tsx`,
  `${A}/comparaisons/[slug]/_v2027/Corps.tsx`,
  `${A}/comparaisons/[slug]/_v2027/jsonld-2027.ts`,
  `${A}/comparaisons/[slug]/_v2027/meta-2027.ts`,
  `${A}/observatoire-ia/_v2027/Corps.tsx`,
  `${A}/observatoire-ia/_v2027/Courbe.tsx`,
  `${A}/observatoire-ia/_v2027/contenu-2027.ts`,
  `${A}/observatoire-ia/_v2027/donnees.ts`,
  `${A}/observatoire-ia/_v2027/jsonld-2027.ts`,
  `${A}/observatoire-ia/_v2027/meta-2027.ts`,
];

const texte = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
const h1 = (html: string) =>
  [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) =>
    (m[1] ?? "")
      .replace(/<[^>]+>/g, "")
      .replace(/&#x27;/g, "'")
      .replace(/\s+/g, " ")
      .trim(),
  );
const types = (html: string) => [...html.matchAll(/"@type":"([A-Za-z]+)"/g)].map((m) => m[1] ?? "");

beforeEach(() => {
  etat.reelles = 0;
  etat.demonstration = 0;
});

describe("interrupteur", () => {
  it("les trois clés de la famille valent « nouvelle » (allumées, lot 3)", () => {
    for (const [cle] of PAGES)
      expect((REFONTE.pages as Record<string, string>)[cle], cle).toBe("nouvelle");
  });
  it("chaque page.tsx porte pageNouvelle(<clé>) et n'importe _v2027 qu'à la demande", () => {
    for (const [cle, f] of PAGES) {
      const src = sansCommentaires(lire(f));
      expect(src, f).toContain(`pageNouvelle("${cle}"`);
      expect(src, f).toMatch(/await import\("\.\/_v2027\//);
      expect(src, f).not.toMatch(/^import .*_v2027/m);
    }
  });
  it("l'ancienne fiche garde dynamicParams = false", () => {
    expect(lire(`${A}/comparaisons/[slug]/page.tsx`)).toContain(
      "export const dynamicParams = false",
    );
  });
});

describe("garde des valeurs interdites et liens", () => {
  it("aucune valeur interdite dans les sources de la famille (sans commentaires)", () => {
    for (const f of SOURCES_FAMILLE)
      expect(trouverInterdits(sansCommentaires(lire(f))), f).toEqual([]);
  });
  it("aucun prix ni montant ni délai chiffré écrit dans les sources", () => {
    for (const f of SOURCES_FAMILLE) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/\d\s?€|€\s?\d|k€|MICRO_DIAGNOSTIC/);
      expect(src, f).not.toMatch(/\d+\s?(?:semaines?|mois)\b/);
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

describe("surcouche contenu-2027 (test d'écart, PC-D14)", () => {
  it("une fiche par comparatif existant, mêmes slugs", async () => {
    const { FICHES_2027, SLUGS_2027 } = await import(
      `@/app/[locale]/comparaisons/_v2027/contenu-2027`
    );
    expect(SLUGS_2027).toEqual(COMPARISONS.map((c) => c.slug));
    expect(Object.keys(FICHES_2027).sort()).toEqual([...SLUGS_2027].sort());
  });
  it("métadonnées des fiches : titre et description EXISTANTS, inchangés", async () => {
    const { metaFiche2027 } = await import(`@/app/[locale]/comparaisons/[slug]/_v2027/meta-2027`);
    for (const c of COMPARISONS) {
      const m = await metaFiche2027(c.slug);
      expect(JSON.stringify(m.title), c.slug).toContain(c.titreMeta ?? "");
      expect(m.description, c.slug).toBe(c.descriptionMeta);
    }
  });
  it("chaque fiche : 4 questions, aucun classement ni note, intérêt dit en tête, « En bref » ≤ 55 mots", async () => {
    const { FICHES_2027 } = await import(`@/app/[locale]/comparaisons/_v2027/contenu-2027`);
    for (const f of Object.values(FICHES_2027) as Array<
      import("@/app/[locale]/comparaisons/_v2027/contenu-2027").Fiche2027
    >) {
      expect(f.faq).toHaveLength(4);
      expect(f.interet).toMatch(/^Notre intérêt : Axion-IA\.com/);
      expect(f.bref.split(/\s+/).length, f.slug).toBeLessThanOrEqual(55);
      expect(f.bref, f.slug).toContain("Axion-IA.com");
      expect(JSON.stringify(f)).not.toMatch(/\bmeilleur\b|\bnote\s+\d|classement\s+:/i);
    }
  });
});

describe("rendu serveur des comparatifs", () => {
  it("hub : un h1, trois fiches liées, FAQPage = FAQ visible, fil d'Ariane, marqueur 2027", async () => {
    const { CorpsComparatifs2027 } = await import(`@/app/[locale]/comparaisons/_v2027/Corps`);
    const { FAQ_HUB_2027 } = await import(`@/app/[locale]/comparaisons/_v2027/contenu-2027`);
    const html = renderToStaticMarkup(<CorpsComparatifs2027 />);
    expect(h1(html)).toEqual(["Comparatifs IA : que choisir pour votre entreprise ?"]);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("/refonte/pages/comparatifs-observatoire.css");
    for (const c of COMPARISONS) expect(html).toContain(`href="/fr/comparaisons/${c.slug}"`);
    expect((html.match(/<details/g) ?? []).length).toBe(FAQ_HUB_2027.length);
    expect(types(html)).toEqual(
      expect.arrayContaining(["CollectionPage", "ItemList", "BreadcrumbList", "FAQPage"]),
    );
    expect((html.match(/<p[^>]*data-en-bref/g) ?? []).length).toBe(1);
    expect(texte(html)).toContain("Réserver un appel");
    expect(texte(html)).not.toMatch(/Demander un audit|MAJ trimestrielle|Neutralité éditoriale/);
  });

  it("chaque fiche : un h1 = titre existant, tableau accessible, FAQPage, Article, sources, aucun prix", async () => {
    const { CorpsFiche2027 } = await import(`@/app/[locale]/comparaisons/[slug]/_v2027/Corps`);
    for (const c of COMPARISONS) {
      const html = renderToStaticMarkup(<CorpsFiche2027 slug={c.slug} />);
      const t = texte(html);
      expect(h1(html), c.slug).toHaveLength(1);
      expect((h1(html)[0] ?? "").replace(/[\u00a0\u202f]/g, " "), c.slug).toBe(c.fr.title);
      expect(html, c.slug).toContain("<caption");
      expect((html.match(/<th scope="row"/g) ?? []).length, c.slug).toBe(6);
      expect(types(html), c.slug).toEqual(
        expect.arrayContaining(["Article", "WebPage", "BreadcrumbList", "FAQPage"]),
      );
      expect(t, c.slug).toContain("Notre intérêt");
      expect(t, c.slug).toContain("Sources consultées");
      expect(t, c.slug).not.toMatch(/\d\s?€|k€|semaines|mois\b/);
      // La date de consultation n'est jamais inventée : rien n'est écrit tant que la constante est vide.
      expect(t, c.slug).not.toContain("consultée le");
      for (const m of html.matchAll(/href="\/fr\/comparaisons\/([a-z-]+)"/g)) {
        expect(
          COMPARISONS.some((x) => x.slug === m[1]),
          `${c.slug} -> ${m[1]}`,
        ).toBe(true);
      }
    }
  });
});

describe("rendu serveur de l'observatoire", () => {
  it("sans réponse réelle : « enquête en cours », aucune part, h1, Dataset avec variables visibles", async () => {
    const { CorpsObservatoire2027 } = await import(`@/app/[locale]/observatoire-ia/_v2027/Corps`);
    const { STUDY_VARIABLES_MEASURED } = await import("@/content/observatoire/study");
    const html = sansFeuille(renderToStaticMarkup(await CorpsObservatoire2027({})));
    // Audit GEO du 22/12/2026, § 3.5 : le bouton vise la cible finale, plus l'adresse qui répond 301.
    expect(html).not.toContain("/observatoire-ia/participer");
    expect(html).toContain('href="/fr/diagnostic#observatoire"');
    expect(h1(html)).toEqual(["L’Observatoire de l’IA dans les entreprises françaises 2026"]);
    expect(html).not.toContain("cx-phare");
    expect(html).not.toMatch(/xx\s?%/i);
    expect(html).toContain("results.pending");
    expect(types(html)).toEqual(
      expect.arrayContaining(["Dataset", "WebPage", "BreadcrumbList", "FAQPage"]),
    );
    for (const v of STUDY_VARIABLES_MEASURED) expect(html).toContain(v.replace(/'/g, "&#x27;"));
    expect(html).toContain("/api/observatoire/export-csv");
    expect(html).toContain("/api/observatoire/export-json");
  });
  it("avec des réponses réelles : parts lues du relevé, segments, courbe et tableau des relevés", async () => {
    etat.reelles = 120;
    const { CorpsObservatoire2027 } = await import(`@/app/[locale]/observatoire-ia/_v2027/Corps`);
    const html = sansFeuille(renderToStaticMarkup(await CorpsObservatoire2027({})));
    expect(html).toContain("<span>61</span>");
    expect(html).toContain("Concurrents équipés");
    expect(html).toContain("Petites et moyennes");
    expect(html).toContain("44\u00a0%");
    expect(html).toContain("cx-courbe");
    expect(html).toContain('"numberOfItems":120');
    expect(html).not.toMatch(/xx\s?%/i);
  });
  it("relevé qui contient des réponses de démonstration : total et parts hors `seed:`, sans courbe", async () => {
    etat.reelles = 90;
    const { CorpsObservatoire2027 } = await import(`@/app/[locale]/observatoire-ia/_v2027/Corps`);
    const html = sansFeuille(renderToStaticMarkup(await CorpsObservatoire2027({})));
    expect(etat.appels.at(-1)).toMatchObject({ sansSeed: true });
    expect(html).toContain("results.basedOn:90");
    expect(html).not.toContain("results.basedOn:120");
    expect(html).not.toContain("cx-courbe");
    expect(html).toContain("Quatre constats");
  });
  it("réponses de démonstration encore en base, réelles plus nombreuses que le relevé : agrégation hors `seed:`", async () => {
    etat.reelles = 150;
    etat.demonstration = 30;
    etat.appels.length = 0;
    const { CorpsObservatoire2027 } = await import(`@/app/[locale]/observatoire-ia/_v2027/Corps`);
    const html = sansFeuille(renderToStaticMarkup(await CorpsObservatoire2027({})));
    expect(etat.appels.at(-1)).toMatchObject({ sansSeed: true });
    expect(html).not.toContain("results.basedOn:120");
    expect(html).not.toContain("cx-courbe");
  });
});

describe("promesses vérifiables du hub et des fiches", () => {
  it("aucune promesse de date de consultation, ni jargon montré, ni promesse inexacte", () => {
    const src = lire(`${A}/comparaisons/_v2027/contenu-2027.ts`).replace(/\/\*[\s\S]*?\*\//g, "");
    const visible = src.replace(/"fine-tuning-vs-rag"/g, "");
    expect(visible).not.toMatch(/sources datées|date de consultation|porte sa date/i);
    expect(visible).not.toMatch(/\bRAG\b|fine-tuning/);
    expect(visible).not.toContain("restent chez vous");
    expect(visible).not.toContain("sans appel externe");
  });
});

describe("feuille de la famille", () => {
  const css = lire("public/refonte/pages/comparatifs-observatoire.css");
  const sansCom = css.replace(/\/\*[\s\S]*?\*\//g, "");
  it("aucun hex ni rgba", () => {
    expect(sansCom).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
  it("toutes les règles sont sous .p27", () => {
    const selecteurs = [...sansCom.matchAll(/(?:^|})\s*([^{}@]+)\{/g)].map((m) =>
      (m[1] ?? "").trim(),
    );
    for (const s of selecteurs) {
      for (const part of s.split(",")) expect(part.trim(), part).toMatch(/^\.p27\b/);
    }
  });
  it("≤ 8 Ko gzip", () => {
    expect(gzipSync(css).length).toBeLessThanOrEqual(8 * 1024);
  });
});

describe("tableau SEO ancien / nouveau", () => {
  it("produit le tableau (TABLEAU_SEO_SORTIE) : title, description, H1, H2, liens, JSON-LD, FAQ", async () => {
    const { CorpsComparatifs2027 } = await import(`@/app/[locale]/comparaisons/_v2027/Corps`);
    const { CorpsFiche2027 } = await import(`@/app/[locale]/comparaisons/[slug]/_v2027/Corps`);
    const { CorpsObservatoire2027 } = await import(`@/app/[locale]/observatoire-ia/_v2027/Corps`);
    const { TITRE_HUB_2027, DESCRIPTION_HUB_2027 } = await import(
      `@/app/[locale]/comparaisons/_v2027/contenu-2027`
    );
    const { TITRE_OBSERVATOIRE_2027, DESCRIPTION_OBSERVATOIRE_2027 } = await import(
      `@/app/[locale]/observatoire-ia/_v2027/contenu-2027`
    );
    etat.reelles = 90;
    const lignes: Array<{
      route: string;
      html: string;
      titre: string;
      desc: string;
      ancien: string;
    }> = [
      {
        route: "/fr/comparaisons",
        html: renderToStaticMarkup(<CorpsComparatifs2027 />),
        titre: TITRE_HUB_2027,
        desc: DESCRIPTION_HUB_2027,
        ancien:
          "IA : prestataire, logiciel ou en interne ? · Axion-IA.com | H1 « Prestataire IA, logiciel ou équipe interne : que choisir ? » | liens /audit, /formations, 3 fiches | JSON-LD CollectionPage + Breadcrumb | pas de FAQ",
      },
      ...COMPARISONS.map((c) => ({
        route: `/fr/comparaisons/${c.slug}`,
        html: renderToStaticMarkup(<CorpsFiche2027 slug={c.slug} />),
        titre: c.titreMeta ?? "",
        desc: c.descriptionMeta ?? "",
        ancien: `${c.titreMeta} (inchangé) | H1 « ${c.fr.title} » | lien /audit | JSON-LD Article + Person + Breadcrumb + FAQPage (ArticleFaq)`,
      })),
      {
        route: "/fr/observatoire-ia",
        html: renderToStaticMarkup(await CorpsObservatoire2027({})),
        titre: TITRE_OBSERVATOIRE_2027,
        desc: DESCRIPTION_OBSERVATOIRE_2027,
        ancien:
          "L'Observatoire de l'IA dans les entreprises françaises 2026 | H1 identique | liens /diagnostic, exports CSV/JSON | JSON-LD Dataset + WebPage + FAQPage (4 q.)",
      },
    ];
    const md = [
      "| Route | Title (nouveau) | Description (nouvelle) | H1 | H2 | Liens sortants | Types JSON-LD | Questions FAQ | Mots | Ancien |",
      "|---|---|---|---|---|---|---|---|---|---|",
      ...lignes.map((l) => {
        const h2 = [...l.html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)]
          .map((m) => texte(m[1] ?? ""))
          .join(" · ");
        const liens = [
          ...new Set([...l.html.matchAll(/href="(\/[^"#]*)"/g)].map((m) => m[1])),
        ].join(", ");
        const ld = [...new Set(types(l.html))].join(", ");
        const q = (l.html.match(/<summary[^>]*data-faq-q/g) ?? []).length;
        return `| ${l.route} | ${l.titre} | ${l.desc} | ${h1(l.html)[0]} | ${h2} | ${liens} | ${ld} | ${q} | ${texte(l.html).split(" ").length} | ${l.ancien} |`;
      }),
    ].join("\n");
    expect(md).toContain("/fr/comparaisons");
    const dossierHtml = process.env["RENDU_HTML_SORTIE"];
    if (dossierHtml) {
      lignes.forEach((l, i) => writeFileSync(`${dossierHtml}/page-${i}.html`, l.html));
    }
    const sortie = process.env["TABLEAU_SEO_SORTIE"];
    if (sortie) writeFileSync(sortie, md + "\n");
  });
});
