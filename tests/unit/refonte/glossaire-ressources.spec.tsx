/**
 * Famille PR 15 · Glossaire, fiche glossaire, Ressources, Baromètre (v2027).
 * - interrupteur : chaque page.tsx porte `pageNouvelle("<clé>"` ; les quatre clés restent à « ancienne » ;
 * - garde des valeurs interdites sur les sources de la famille ; liens sortants = pages sur disque ;
 * - rendu serveur : un seul h1, 105 définitions complètes, JSON-LD, chiffres lus dans `donnees.ts` ;
 * - surcouche `contenu-2027` : test d'écart (rien ne change hors de ce qui est écrit) ;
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
import {
  ALL_GLOSSARY_TERMS_EXTENDED,
  GLOSSARY_OFFERS,
  GLOSSARY_FAQ_LINKS,
} from "@/content/glossary-extension";
import { FAQ_GLOBAL } from "@/content/transversal";
import { CHIFFRES_CLES, PAYANT_IMPACT, SOURCES } from "@/content/barometre-2027/donnees";
import {
  LIBELLES_FAQ_2027,
  METAS_FICHES_2027,
  REMPLACEMENTS_BAROMETRE_2027,
  offreFiche2027,
  payantImpact2027,
} from "@/content/contenu-2027/glossaire-ressources";

vi.mock("@/server/exporters/knowledge-rss", () => ({
  listPublicEntriesForFeed: async () => [
    {
      entryId: "e1",
      type: "article",
      title: "Un article de test",
      url: "/blog/un-article",
      excerpt: "Résumé de test.",
      publishedAt: new Date("2026-11-20T10:00:00Z"),
    },
  ],
}));

// Bloc d'infographies : composant serveur asynchrone qui lit la base ; sans objet ici.
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const A = "src/app/[locale]";
const PAGES: ReadonlyArray<[string, string]> = [
  ["glossaire", `${A}/glossaire/page.tsx`],
  ["glossaire-fiche", `${A}/glossaire/[slug]/page.tsx`],
  ["ressources", `${A}/ressources/page.tsx`],
  ["barometre", `${A}/ressources/barometre-ia-tpe-pme-2027/page.tsx`],
];
const SOURCES_FAMILLE = [
  `${A}/glossaire/_v2027/Corps.tsx`,
  `${A}/glossaire/_v2027/Pictos.tsx`,
  `${A}/glossaire/_v2027/RechercheMots.tsx`,
  `${A}/glossaire/_v2027/commun.tsx`,
  `${A}/glossaire/_v2027/contenu-2027.ts`,
  `${A}/glossaire/_v2027/jsonld-2027.ts`,
  `${A}/glossaire/_v2027/meta-2027.ts`,
  `${A}/glossaire/[slug]/_v2027/Corps.tsx`,
  `${A}/glossaire/[slug]/_v2027/HerosFiche.tsx`,
  `${A}/glossaire/[slug]/_v2027/jsonld-2027.ts`,
  `${A}/glossaire/[slug]/_v2027/meta-2027.ts`,
  `${A}/ressources/_v2027/Corps.tsx`,
  `${A}/ressources/_v2027/contenu-2027.ts`,
  `${A}/ressources/_v2027/meta-2027.ts`,
  `${A}/ressources/_v2027/final-2027.tsx`,
  `${A}/ressources/_v2027/icones-2027.tsx`,
  `${A}/ressources/barometre-ia-tpe-pme-2027/_v2027/contenu-2027.ts`,
  `${A}/ressources/barometre-ia-tpe-pme-2027/_v2027/Corps.tsx`,
  `${A}/ressources/barometre-ia-tpe-pme-2027/_v2027/meta-2027.ts`,
  "src/content/contenu-2027/glossaire-ressources.ts",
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
  it("glossaire, fiche, ressources et barometre (allumé au lot 3) sont « nouvelle »", () => {
    for (const [cle] of PAGES) {
      expect((REFONTE.pages as Record<string, string>)[cle], cle).toBe("nouvelle");
    }
  });
  it("chaque page.tsx porte pageNouvelle(<clé>) et n'importe _v2027 qu'à la demande", () => {
    for (const [cle, f] of PAGES) {
      const src = sansCommentaires(lire(f));
      expect(src, f).toContain(`pageNouvelle("${cle}"`);
      expect(src, f).toMatch(/await import\("\.\/_v2027\//);
    }
  });
  it("l'ancienne version de glossaire/[slug] garde dynamicParams = false", () => {
    expect(lire(`${A}/glossaire/[slug]/page.tsx`)).toContain("export const dynamicParams = false");
  });
});

describe("garde des valeurs interdites et liens", () => {
  it("aucune valeur interdite dans les sources de la famille (sans commentaires)", () => {
    for (const f of SOURCES_FAMILLE) {
      // « TPE et PME » : nom de la publication et statistique sur une catégorie, permis (registre § 4, CORRECTIONS-REGISTRE).
      const src = sansCommentaires(lire(f))
        .replace(/TPE et PME/g, "TPE_ET_PME")
        // Adresse de la page baromètre (`…-ia-tpe-pme-2027`) : une URL n'est pas du texte public.
        .replace(/barometre-ia-tpe-pme-2027/g, "barometre-ia-2027");
      expect(trouverInterdits(src), f).toEqual([]);
    }
  });
  it("aucun prix ni « Diagnostic IA » écrit dans les sources", () => {
    for (const f of SOURCES_FAMILLE) {
      expect(sansCommentaires(lire(f)), f).not.toMatch(/\d\s?€|€\s?\d|MICRO_DIAGNOSTIC/);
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
  it("les termes de « Six mots pour commencer » existent", async () => {
    const { MOTS_POUR_COMMENCER } = await import(`@/app/[locale]/glossaire/_v2027/contenu-2027`);
    const slugs = new Set(ALL_GLOSSARY_TERMS_EXTENDED.map((t) => t.slug));
    for (const s of MOTS_POUR_COMMENCER) expect(slugs.has(s), s).toBe(true);
  });
});

describe("surcouche contenu-2027 (test d'écart, PC-D14)", () => {
  it("les clés de la surcouche existent dans la source", () => {
    const ids = new Set(FAQ_GLOBAL.map((f) => f.id));
    for (const id of Object.keys(LIBELLES_FAQ_2027)) expect(ids.has(id), id).toBe(true);
    const slugs = new Set(ALL_GLOSSARY_TERMS_EXTENDED.map((t) => t.slug));
    for (const s of Object.keys(METAS_FICHES_2027)) expect(slugs.has(s), s).toBe(true);
    for (const [de] of REMPLACEMENTS_BAROMETRE_2027) {
      expect(
        PAYANT_IMPACT.some((p) => p.includes(de)),
        de,
      ).toBe(true);
    }
  });
  it("les libellés de FAQ de la surcouche ne disent jamais « obligation(s) / obligatoire »", () => {
    for (const l of Object.values(LIBELLES_FAQ_2027))
      expect(l).not.toMatch(/obligatoire|obligation/i);
  });
  it("offre : seule la formule « mise en place » change, href et texte inchangés", () => {
    for (const k of Object.keys(GLOSSARY_OFFERS) as Array<keyof typeof GLOSSARY_OFFERS>) {
      const nouveau = offreFiche2027(k);
      expect(nouveau.href).toBe(GLOSSARY_OFFERS[k].href);
      expect(nouveau.texte).toBe(GLOSSARY_OFFERS[k].texte);
      if (k === "automatisations") {
        expect(nouveau.lien).toBe("découvrez notre service de mise en place de l’IA");
        expect(nouveau.lien).not.toMatch(/Implémentation/);
      } else expect(nouveau.lien).toBe(GLOSSARY_OFFERS[k].lien);
    }
  });
  it("baromètre : seul le fragment « chiffre d'affaires » change ; chaque chiffre est conservé", () => {
    const nouveau = payantImpact2027();
    expect(nouveau).toHaveLength(PAYANT_IMPACT.length);
    nouveau.forEach((n, i) => {
      const a = PAYANT_IMPACT[i] ?? "";
      expect(n).not.toMatch(/chiffre d.affaires/i);
      expect(n.match(/\d+\s?%/g)).toEqual(a.match(/\d+\s?%/g));
    });
  });
});

describe("rendu serveur du glossaire", () => {
  it("hub : un seul h1, 105 définitions complètes dans le HTML, DefinedTermSet complet, marqueur 2027", async () => {
    const { CorpsGlossaire2027 } = await import(`@/app/[locale]/glossaire/_v2027/Corps`);
    const html = renderToStaticMarkup(<CorpsGlossaire2027 />);
    expect(h1(html)).toEqual(["Glossaire de l’IA en entreprise"]);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("/refonte/pages/glossaire-ressources.css");
    expect(html).toContain("/refonte/pages/glossaire.css");
    expect(html).toContain("Rechercher un mot");
    expect(html).toMatch(/Comment <em[^>]*>lire<\/em> ce glossaire/);
    expect(html).toContain(`Les ${ALL_GLOSSARY_TERMS_EXTENDED.length} mots, famille par`);
    expect(html).toContain("dans votre entreprise");
    expect(html).toContain("Parlons-en.");
    expect((html.match(/<dt>/g) ?? []).length).toBe(ALL_GLOSSARY_TERMS_EXTENDED.length);
    expect((html.match(/"@type":"DefinedTerm"/g) ?? []).length).toBe(
      ALL_GLOSSARY_TERMS_EXTENDED.length,
    );
    for (const t of ALL_GLOSSARY_TERMS_EXTENDED) {
      expect(html, t.slug).toContain(`href="/fr/glossaire/${t.slug}"`);
    }
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('data-aeo="glossary-intro"');
    expect(html).not.toMatch(/Implémentation IA/);
  });

  it("les 105 fiches : un h1 de 10 mots au plus, définition citable, trois temps, JSON-LD DefinedTerm, aucun lien mort", async () => {
    const { CorpsFiche2027 } = await import(`@/app/[locale]/glossaire/[slug]/_v2027/Corps`);
    const slugs = new Set(ALL_GLOSSARY_TERMS_EXTENDED.map((t) => t.slug));
    for (const t of ALL_GLOSSARY_TERMS_EXTENDED) {
      const html = renderToStaticMarkup(<CorpsFiche2027 slug={t.slug} />);
      const titres = h1(html);
      expect(titres, t.slug).toHaveLength(1);
      expect((titres[0] ?? "").split(/\s+/).length, t.slug).toBeLessThanOrEqual(10);
      expect(html, t.slug).toContain('data-aeo="glossary-definition"');
      expect(html, t.slug).toContain("Qu’est-ce que «");
      expect(html, t.slug).toContain("Un exemple en entreprise");
      expect(html, t.slug).not.toContain("Exemple dans une PME");
      expect(html, t.slug).toContain('"@type":"DefinedTerm"');
      // Les termes liés portent la définition ENTIÈRE (l'ancienne page la coupait à 110 caractères).
      expect(html, t.slug).not.toContain("…");
      for (const m of html.matchAll(/href="\/fr\/glossaire\/([a-z0-9-]+)"/g)) {
        expect(slugs.has(m[1] ?? ""), `${t.slug} -> ${m[1]}`).toBe(true);
      }
    }
  });

  it("premier écran de la fiche : bouton d'appel vers /fr/appel, insécable avant les deux-points du h1", async () => {
    const { CorpsFiche2027 } = await import(`@/app/[locale]/glossaire/[slug]/_v2027/Corps`);
    for (const t of ALL_GLOSSARY_TERMS_EXTENDED) {
      const html = renderToStaticMarkup(<CorpsFiche2027 slug={t.slug} />);
      const heros = html.match(/<section[^>]*class="gf-hero"[\s\S]*?<\/section>/)?.[0] ?? "";
      // H10 : lien nu, l'emplacement part dans l'événement Plausible « Appel clic » (classe du lien).
      expect(heros, t.slug).toMatch(/<a [^>]*href="\/fr\/appel"/);
      expect(heros, t.slug).toMatch(/plausible-event-depuis=glossaire-fiche"/);
      expect(heros, t.slug).toMatch(/\u00a0: <em[^>]*>définition simple<\/em><\/h1>/);
    }
  });

  it("la fiche « ai-act » : libellé de la FAQ liée sans « obligations »", async () => {
    const { CorpsFiche2027 } = await import(`@/app/[locale]/glossaire/[slug]/_v2027/Corps`);
    expect(GLOSSARY_FAQ_LINKS["ai-act"]).toContain("ai-act-2026");
    const html = renderToStaticMarkup(<CorpsFiche2027 slug="ai-act" />);
    expect(html).toContain("AI Act : former vos équipes (article 4)");
  });
});

describe("rendu serveur des ressources et du baromètre", () => {
  it("ressources : un h1, flux RSS, liens des dix portes, publications de la base, ItemList", async () => {
    const { CorpsRessources2027 } = await import(`@/app/[locale]/ressources/_v2027/Corps`);
    const html = renderToStaticMarkup(await CorpsRessources2027());
    expect(h1(html)).toEqual(["Ressources IA pour décider plus vite"]);
    expect(html).toContain('href="/fr/ressources/feed.xml"');
    expect(html).toContain("Un article de test");
    expect(html).toContain('"@type":"ItemList"');
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toMatch(new RegExp(`>${ALL_GLOSSARY_TERMS_EXTENDED.length} ?<`));
    // Bande baromètre : trois valeurs lues dans EVOLUTION (dernière colonne de chaque ligne).
    const { EVOLUTION } = await import("@/content/barometre-2027/donnees");
    for (const l of EVOLUTION.lignes) expect(html).toContain(`<b>${l[l.length - 1]}</b>`);
    const tpe = EVOLUTION.lignes.find((l) => l[0]?.startsWith("TPE ("));
    expect(html).toMatch(new RegExp(`<b>${tpe?.[3]}</b><span>des TPE`));
  });

  it("baromètre : un h1, tous les chiffres clés et toutes les sources, tableaux accessibles, JSON-LD Article + Dataset", async () => {
    const { CorpsBarometre2027 } = await import(
      `@/app/[locale]/ressources/barometre-ia-tpe-pme-2027/_v2027/Corps`
    );
    const html = renderToStaticMarkup(<CorpsBarometre2027 />);
    expect(h1(html)).toEqual(["Baromètre : l’IA dans les TPE et PME françaises"]);
    const t = texte(html).replace(/\s+/g, " ");
    for (const c of CHIFFRES_CLES) expect(t, c.valeur).toContain(c.phrase);
    for (const s of SOURCES) {
      expect(html).toContain(`href="${s.url.replace(/&/g, "&amp;")}"`);
    }
    expect((html.match(/<caption/g) ?? []).length).toBeGreaterThanOrEqual(7);
    expect(html).toContain('"@type":"Dataset"');
    expect(html).toContain('"@type":"Article"');
    expect(t).not.toMatch(/chiffre d.affaires/i);
    expect(t).not.toMatch(/pour un dirigeant de TPE ou PME/);
    expect(t).toContain("Ce que cela change pour votre avance");
  });

  /** Lignes du tableau dont la légende est `titre`, découpées en cellules (HTML brut). */
  const lignesDuTableau = (html: string, titre: string): string[][] => {
    const table = [...html.matchAll(/<table[\s\S]*?<\/table>/g)]
      .map((m) => m[0])
      .find((x) => texte(x).includes(titre));
    const corps = /<tbody[\s\S]*<\/tbody>/.exec(table ?? "")?.[0] ?? "";
    return [...corps.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((l) =>
      [...l[0].matchAll(/<t[hd][\s\S]*?<\/t[hd]>/g)].map((c) => c[0]),
    );
  };
  const compact = (html: string) => texte(html).replace(/\s+/g, " ").trim();
  const BARRE = '<i style="--w:';

  it("baromètre : « 46 % (page) / 47 % (rapport) » garde sa précision à côté de la valeur", async () => {
    const { PAR_SECTEUR, USAGES } = await import("@/content/barometre-2027/donnees");
    const { CorpsBarometre2027 } = await import(
      `@/app/[locale]/ressources/barometre-ia-tpe-pme-2027/_v2027/Corps`
    );
    const html = renderToStaticMarkup(<CorpsBarometre2027 />);
    const cellule = (secteur: string) =>
      lignesDuTableau(html, PAR_SECTEUR.titre).find((l) => compact(l[0] ?? "") === secteur)?.[1];
    const finance = cellule("Activités financières");
    expect(finance).toMatch(/<b>46 %<small> \(page\) \/ 47 % \(rapport\)<\/small><\/b>/);
    // Sans précision, aucun <small> vide.
    expect(cellule("Services à la personne")).toContain("<b>45 %</b>");
    // Aucune cellule ne perd un caractère de sa donnée.
    for (const t of [PAR_SECTEUR, USAGES]) {
      expect(
        lignesDuTableau(html, t.titre).map((l) => l.map(compact)),
        t.titre,
      ).toEqual(t.lignes);
    }
  });

  it("baromètre : les freins UE27 ne portent une barre que sur la dernière colonne, les séries sur toutes", async () => {
    const { EVOLUTION, FREINS_UE27 } = await import("@/content/barometre-2027/donnees");
    const { CorpsBarometre2027 } = await import(
      `@/app/[locale]/ressources/barometre-ia-tpe-pme-2027/_v2027/Corps`
    );
    const html = renderToStaticMarkup(<CorpsBarometre2027 />);
    const freins = lignesDuTableau(html, FREINS_UE27.titre);
    expect(freins).toHaveLength(FREINS_UE27.lignes.length);
    for (const l of freins) {
      expect(l.map((c) => c.includes(BARRE))).toEqual([false, false, true]);
    }
    const evolution = lignesDuTableau(html, EVOLUTION.titre);
    expect(evolution).toHaveLength(EVOLUTION.lignes.length);
    for (const l of evolution) {
      expect(l.map((c) => c.includes(BARRE))).toEqual([false, true, true, true]);
    }
  });
});

describe("feuille du glossaire", () => {
  const brut = lire("public/refonte/pages/glossaire.css");
  const css = brut.replace(/\/\*[\s\S]*?\*\//g, "");
  it("aucun hex, aucun rgba, aucune « menthe »", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(|menthe/i);
  });
  it("toutes les règles sont sous .p27 ; ≤ 8 Ko gzip", () => {
    const hors = [...css.matchAll(/([^{}@]+)\{/g)]
      .map((m) => (m[1] ?? "").trim())
      .filter((x) => x && !/^(?:from|to|\d+%|media\b.*)$/.test(x))
      .flatMap((x) => x.split(","))
      .map((x) => x.trim())
      .filter((x) => x && !x.startsWith(".p27"));
    expect(hors).toEqual([]);
    expect(gzipSync(brut).length).toBeLessThanOrEqual(8 * 1024);
  });
});

describe("feuille de la famille", () => {
  const brut = lire("public/refonte/pages/glossaire-ressources.css");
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
  it("aucune police sous 16 px (texte courant) : pas de taille en px inférieure à 16", () => {
    for (const m of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(16);
    }
  });
});
