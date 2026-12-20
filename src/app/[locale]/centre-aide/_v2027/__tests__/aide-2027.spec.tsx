/**
 * Centre d'aide v2027 : garde des valeurs interdites (surcouche et sources), corrections du registre appliquées,
 * toutes les URL conservées, un seul H1, liens résolus, JSON-LD présents, feuille propre, aucun JS client.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { HELP_ARTICLES } from "@/content/transversal";
import { REFONTE } from "@/lib/refonte/pages";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: string; children: ReactNode }) => (
    <a href={String(href)} {...r}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { slugify } from "@/lib/slug";

import { CORRECTIONS_AIDE, HUB_AIDE } from "../contenu-2027";
import { STRUCTURE_ARTICLES } from "../structure-2027";
import { themesDe, vueArticle, voirAussi } from "../donnees";
import { CorpsArticleAide2027, CorpsHubAide2027, CorpsThemeAide2027 } from "../CorpsAide";

const DOSSIER = resolve(__dirname, "..");
const RACINE = resolve(__dirname, "../../../../../..");
const articles = HELP_ARTICLES.map(vueArticle);
const themes = themesDe(articles);
const h1 = (html: string) => html.match(/<h1[\s>]/g)?.length ?? 0;

describe("contenu", () => {
  it("aucune valeur interdite dans la surcouche et le hub", () => {
    for (const c of textesDe([CORRECTIONS_AIDE, HUB_AIDE]))
      expect(trouverInterdits(c), c).toEqual([]);
  });

  it("les corrections du registre sont appliquées : ni durée, ni nombre de pages, ni détail technique, ni forfait", () => {
    const t = articles.map((a) => `${a.extrait} ${a.corps}`).join(" ");
    for (const interdit of [
      /\b5 jours\b/,
      /8-15/,
      /25-40/,
      /\b2 h\b/,
      /6-8 semaines/,
      /\b[124](?:-\d)? semaines?\b/,
      /48 h/,
      /CPX32/,
      /Frankfurt/,
      /sous 30 jours/,
      /4 h\/mois/,
      /devis fixe/i,
      /comptes-rendus/,
    ])
      expect(t, String(interdit)).not.toMatch(interdit);
    expect(CORRECTIONS_AIDE["phases-implementation"]!.body).toContain(
      "de quelques jours pour un projet simple à plusieurs mois pour une intégration complexe",
    );
  });

  it("les six articles et leurs slugs et thèmes sont ceux de l'ancien code (aucune URL perdue) ; les titres sont ceux de la maquette", () => {
    expect(articles.map((a) => a.slug)).toEqual(HELP_ARTICLES.map((a) => a.slug));
    expect(articles.map((a) => a.categorieSlug)).toEqual(
      HELP_ARTICLES.map((a) => slugify(a.category)),
    );
    expect(articles.map((a) => a.titre)).toEqual(
      HELP_ARTICLES.map((a) => STRUCTURE_ARTICLES[a.slug]!.titre),
    );
    expect(themes.length).toBe(6);
    expect(
      Object.keys(CORRECTIONS_AIDE).every((s) => HELP_ARTICLES.some((a) => a.slug === s)),
    ).toBe(true);
  });
});

describe("rendu", () => {
  const pages: Array<[string, string]> = [
    ["hub", renderToStaticMarkup(<CorpsHubAide2027 articles={articles} />)],
    ...themes.map((t): [string, string] => [
      `thème ${t.slug}`,
      renderToStaticMarkup(
        <CorpsThemeAide2027 slug={t.slug} nom={t.nom} articles={t.articles} tousThemes={themes} />,
      ),
    ]),
    ...articles.map((a): [string, string] => [
      `article ${a.slug}`,
      renderToStaticMarkup(<CorpsArticleAide2027 article={a} voirAussi={voirAussi(articles, a)} />),
    ]),
  ];

  it("13 pages : un seul H1 chacune, aucune valeur interdite dans le texte rendu", () => {
    expect(pages.length).toBe(13);
    for (const [nom, html] of pages) {
      expect(h1(html), nom).toBe(1);
      const texte = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ");
      expect(trouverInterdits(texte), nom).toEqual([]);
    }
  });

  it("tous les liens internes (/fr/…) correspondent à une page ou à une redirection", () => {
    for (const [nom, html] of pages)
      for (const m of html.matchAll(/href="(\/fr[^"#]*)"/g)) {
        const href = m[1]!.replace(/^\/fr/, "") || "/";
        expect(lienResolu(href) || href === "/", `${nom} : ${m[1]}`).toBe(true);
      }
  });

  it("le hub lie les 6 thèmes et les 6 questions ; l'article porte « En bref », le bandeau IA, Article et le lien Markdown", () => {
    const hub = pages[0]![1];
    for (const t of themes) expect(hub).toContain(`/fr/centre-aide/categorie/${t.slug}`);
    for (const a of articles) expect(hub).toContain(`/fr/centre-aide/${a.slug}`);
    expect(hub).toContain('data-aeo="help-intro"');
    const art = pages.find(([n]) => n === "article facturation-tva")![1];
    expect(art).toContain('data-aeo="tldr"');
    expect(art).toContain("IA-assisté");
    expect(art).toContain('"@type":"Article"');
    expect(art).toContain('"@type":"Question"');
    expect(art).not.toContain("QAPage");
    expect(art).toContain('href="/api/markdown/centre-aide/facturation-tva"');
    expect(art).toContain('href="/fr/transparence"');
  });

  it("maquette 19/12 : compteurs et recherche du hub, thèmes avec pictos, bloc final « Une autre question ? »", () => {
    const hub = pages[0]![1];
    expect(hub).toContain("Chercher une question");
    expect(hub).toContain("<b>6</b><span>questions</span>");
    expect(hub).toContain("Des réponses courtes pour avancer vite");
    for (const [nom, html] of pages) {
      expect(html, nom).toContain("Une autre ");
      expect(html, nom).toContain("Nous écrire");
      expect(html, nom).not.toContain("/fr/appel");
    }
    const cat = pages.find(([n]) => n === "thème comprendre-un-audit-ia")![1];
    expect(cat).toContain('<em class="p27-acc">Comprendre un audit IA</em>');
    expect(cat).not.toContain("Catégorie");
  });

  it("l'interrupteur reste éteint", () => {
    expect(REFONTE.pages.aide).toBe("ancienne");
    expect(REFONTE.pages["aide-article"]).toBe("ancienne");
  });
});

describe("sources", () => {
  for (const f of [
    "CorpsAide.tsx",
    "contenu-2027.ts",
    "donnees.ts",
    "meta-2027.ts",
    "structure-2027.ts",
  ]) {
    it(`${f} : aucun « use client », aucune valeur interdite`, () => {
      const src = sansCommentaires(readFileSync(resolve(DOSSIER, f), "utf8"));
      expect(src).not.toMatch(/["']use client["']/);
      if (f === "CorpsAide.tsx") expect(trouverInterdits(src.replace(/<[^>]+>/g, " "))).toEqual([]);
    });
  }

  it("la feuille aide.css : tout sous .p27, aucun hex, aucun rgba", () => {
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/aide.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    const selecteurs = [...css.matchAll(/(?:^|})\s*([^{}@]+)\{/g)].map((m) => m[1]!.trim());
    for (const lot of selecteurs)
      for (const s of lot.split(",")) expect(s.trim().startsWith(".p27"), s).toBe(true);
  });
});
