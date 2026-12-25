/**
 * Pages de confiance et de ressources (lot GEO et SEO du 25/12/2026) : chaque page est rendue par son propre
 * `page.tsx` (métadonnées servies et corps réel), puis mesurée avec les mêmes règles. Les bouchons sont dans le test.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { prerender } from "react-dom/static";

import { ALL_GLOSSARY_TERMS_EXTENDED } from "@/content/glossary-extension";
import messages from "@/messages/fr.json";
import { articlesAide, themesDe } from "../../../../src/app/[locale]/centre-aide/_v2027/donnees";

type Parametres = Record<string, string>;
interface ModulePage {
  default: (p: never) => ReactNode | Promise<ReactNode>;
  generateMetadata?: (p: never) => Promise<Metadata>;
  generateStaticParams?: () => unknown;
}
export interface PageMesuree {
  chemin: string;
  module: () => Promise<unknown>;
  params?: Parametres;
}

const statiques = async (
  module: () => Promise<unknown>,
  cle: string,
  chemin: (v: string) => string,
): Promise<PageMesuree[]> => {
  const m = (await module()) as ModulePage;
  const liste = (await m.generateStaticParams?.()) as Parametres[];
  const valeurs = [
    ...new Set(liste.filter((p) => (p["locale"] ?? "fr") === "fr").map((p) => p[cle]!)),
  ];
  return valeurs.map((v) => ({ chemin: chemin(v), module, params: { [cle]: v } }));
};

/** Toutes les pages du lot, fiches comprises. */
export async function pagesDuLot(): Promise<PageMesuree[]> {
  const articles = await articlesAide();
  // Écrites à la main : `import()` d'un chemin littéral, pour que Vite et TypeScript les suivent.
  const comparaison = () => import("../../../../src/app/[locale]/comparaisons/[slug]/page");
  const terme = () => import("../../../../src/app/[locale]/glossaire/[slug]/page");
  const aide = () => import("../../../../src/app/[locale]/centre-aide/[slug]/page");
  const theme = () => import("../../../../src/app/[locale]/centre-aide/categorie/[slug]/page");
  return [
    { chemin: "/a-propos", module: () => import("../../../../src/app/[locale]/a-propos/page") },
    {
      chemin: "/methodologie",
      module: () => import("../../../../src/app/[locale]/methodologie/page"),
    },
    {
      chemin: "/transparence",
      module: () => import("../../../../src/app/[locale]/transparence/page"),
    },
    {
      chemin: "/charte-editoriale",
      module: () => import("../../../../src/app/[locale]/charte-editoriale/page"),
    },
    { chemin: "/presse", module: () => import("../../../../src/app/[locale]/presse/page") },
    {
      chemin: "/presse/kit-media",
      module: () => import("../../../../src/app/[locale]/presse/kit-media/page"),
    },
    ...(await statiques(
      () => import("../../../../src/app/[locale]/presse/[slug]/page"),
      "slug",
      (s) => `/presse/${s}`,
    )),
    { chemin: "/avis", module: () => import("../../../../src/app/[locale]/avis/page") },
    {
      chemin: "/avis/charte",
      module: () => import("../../../../src/app/[locale]/avis/charte/page"),
    },
    {
      chemin: "/avis/deposer",
      module: () => import("../../../../src/app/[locale]/avis/deposer/page"),
    },
    {
      chemin: "/comparaisons",
      module: () => import("../../../../src/app/[locale]/comparaisons/page"),
    },
    ...(await statiques(comparaison, "slug", (s) => `/comparaisons/${s}`)),
    { chemin: "/glossaire", module: () => import("../../../../src/app/[locale]/glossaire/page") },
    ...ALL_GLOSSARY_TERMS_EXTENDED.map((t) => ({
      chemin: `/glossaire/${t.slug}`,
      module: terme,
      params: { slug: t.slug },
    })),
    { chemin: "/stack-ia", module: () => import("../../../../src/app/[locale]/stack-ia/page") },
    ...(await statiques(
      () => import("../../../../src/app/[locale]/stack-ia/[tool]/page"),
      "tool",
      (s) => `/stack-ia/${s}`,
    )),
    { chemin: "/livres", module: () => import("../../../../src/app/[locale]/livres/page") },
    ...(await statiques(
      () => import("../../../../src/app/[locale]/livres/[slug]/page"),
      "slug",
      (s) => `/livres/${s}`,
    )),
    {
      chemin: "/observatoire-ia",
      module: () => import("../../../../src/app/[locale]/observatoire-ia/page"),
    },
    { chemin: "/podcast", module: () => import("../../../../src/app/[locale]/podcast/page") },
    { chemin: "/ressources", module: () => import("../../../../src/app/[locale]/ressources/page") },
    {
      chemin: "/ressources/barometre-ia-tpe-pme-2027",
      module: () =>
        import("../../../../src/app/[locale]/ressources/barometre-ia-tpe-pme-2027/page"),
    },
    { chemin: "/guide-ia", module: () => import("../../../../src/app/[locale]/guide-ia/page") },
    {
      chemin: "/centre-aide",
      module: () => import("../../../../src/app/[locale]/centre-aide/page"),
    },
    ...themesDe(articles).map((t) => ({
      chemin: `/centre-aide/categorie/${t.slug}`,
      module: theme,
      params: { slug: t.slug },
    })),
    ...articles.map((a) => ({
      chemin: `/centre-aide/${a.slug}`,
      module: aide,
      params: { slug: a.slug },
    })),
    { chemin: "/contact", module: () => import("../../../../src/app/[locale]/contact/page") },
    { chemin: "/appel", module: () => import("../../../../src/app/[locale]/appel/page") },
    {
      chemin: "/cartographie",
      module: () => import("../../../../src/app/[locale]/cartographie/page"),
    },
    {
      chemin: "/connaissances",
      module: () => import("../../../../src/app/[locale]/connaissances/page"),
    },
    {
      chemin: "/connaissances/page/2",
      module: () => import("../../../../src/app/[locale]/connaissances/page/[num]/page"),
      params: { num: "2" },
    },
    {
      chemin: "/connaissances/fiche-1",
      module: () => import("../../../../src/app/[locale]/connaissances/[slug]/page"),
      params: { slug: "fiche-1" },
    },
    {
      chemin: "/actualites",
      module: () => import("../../../../src/app/[locale]/actualites/page"),
    },
    {
      chemin: "/actualites/breve-1",
      module: () => import("../../../../src/app/[locale]/actualites/[slug]/page"),
      params: { slug: "breve-1" },
    },
  ];
}

const MARQUE = " · Axion-IA.com";
const decoder = (t: string): string =>
  t
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
export const texteDe = (html: string): string =>
  decoder(
    html
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(style|script)\b[\s\S]*?<\/\1>/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[\s\u00a0\u202f]+/g, " ")
    .trim();

/** Comparaison sans tenir compte des espaces : une balise au milieu d'une phrase en ajoute une. */
const serre = (t: string): string => t.replace(/[\s\u00a0\u202f]+/g, "").replace(/’/g, "'");

/** Phrases d'un bloc (« IA.com », « art. 5 » ne coupent pas : il faut une majuscule après l'espace). */
export const phrases = (t: string): string[] =>
  t.split(/(?<=[.!?…])\s+(?=[A-ZÀ-ÝÉÈ«“"(])/u).filter(Boolean);

export interface Mesure {
  chemin: string;
  titre: string;
  description: string;
  indexee: boolean;
  h1: string[];
  bref: string[];
  phrasesBref: number;
  noeuds: Array<Record<string, unknown>>;
  /** Images sans attribut `alt` ; images et SVG annoncés (`role="img"`) sans nom. */
  imagesMuettes: string[];
  liens: string[];
  questionsInvisibles: string[];
  html: string;
}

async function rendre(noeud: ReactNode): Promise<string> {
  // Les formulaires (composants clients, hors de ce lot) lisent leurs libellés dans ce fournisseur.
  const { prelude } = await prerender(
    <NextIntlClientProvider locale="fr" messages={messages} timeZone="Europe/Paris">
      {noeud}
    </NextIntlClientProvider>,
  );
  return new Response(prelude).text();
}

export async function mesurer(p: PageMesuree): Promise<Mesure> {
  const m = (await p.module()) as ModulePage;
  const props = {
    params: Promise.resolve({ locale: "fr", ...p.params }),
    searchParams: Promise.resolve({}),
  } as never;
  const meta = (await m.generateMetadata?.(props)) ?? {};
  return analyser(p.chemin, meta, await m.default(props));
}

/** Mesure d'un corps déjà construit (pages d'avis, fermées tant qu'aucun avis n'est publié). */
export async function analyser(chemin: string, meta: Metadata, corps: ReactNode): Promise<Mesure> {
  const t = meta.title;
  const titre =
    typeof t === "string" ? `${t}${MARQUE}` : ((t as { absolute?: string })?.absolute ?? "");
  const html = await rendre(corps);
  const noeuds = [
    ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
  ].flatMap((s) => {
    const o = JSON.parse(s[1]!) as Record<string, unknown>;
    return (o["@graph"] ?? [o]) as Array<Record<string, unknown>>;
  });
  const visible = serre(texteDe(html));
  const bref = [
    ...html.matchAll(/<(\w+)[^>]*\sdata-en-bref(?:="[^"]*")?[^>]*>([\s\S]*?)<\/\1>/g),
  ].map((b) => texteDe(b[2]!));
  // `robots` est un objet ou une chaîne (« noindex, follow »).
  const r = meta.robots;
  const questionsInvisibles = noeuds
    .filter((n) => n["@type"] === "FAQPage")
    .flatMap((n) => n["mainEntity"] as Array<{ name: string; acceptedAnswer: { text: string } }>)
    .filter(
      (q) =>
        !visible.includes(serre(q.name)) ||
        !phrases(q.acceptedAnswer.text).every((ph) => visible.includes(serre(ph))),
    )
    .map((q) => q.name);
  return {
    chemin,
    titre,
    description: String(meta.description ?? ""),
    indexee:
      typeof r === "string"
        ? !/noindex/i.test(r)
        : (r as { index?: boolean } | undefined)?.index !== false,
    h1: [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((h) => texteDe(h[1]!)),
    bref,
    phrasesBref: phrases(bref.join(" ")).length,
    noeuds,
    imagesMuettes: [
      ...[...html.matchAll(/<img\b[^>]*>/g)].map((i) => i[0]).filter((i) => !/\salt="/.test(i)),
      ...[...html.matchAll(/<svg\b[^>]*role="img"[^>]*>/g)]
        .map((i) => i[0])
        .filter((i) => !/aria-label(?:ledby)?="[^"]+"/.test(i)),
    ],
    liens: [
      ...new Set(
        [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)]
          .map((a) => decoder(a[1]!))
          .filter((h) => h.startsWith("/")),
      ),
    ],
    questionsInvisibles,
    html,
  };
}
