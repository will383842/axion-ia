/**
 * `NOINDEX_STATIC_PATHS` comparée aux pages réelles et à la liste des pages exclues du plan du site.
 * Périmée, elle faisait dire au Site Explorer (et au relevé « hors plan ») que `/simulateur`, `noindex`,
 * était indexable, donc à remettre au plan.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { EXCLUDED_FROM_INDEX } from "../sitemap";
import {
  computeIndexability,
  NOINDEX_STATIC_PATHS,
  PAGES_SANS_LANGUE_HORS_INDEX,
  RAISONS_HORS_INDEX,
} from "@/server/site-explorer/indexability";
import { lecteurDeRedirections } from "@/server/seo-pilotage/redirections-declarees/declarations";

const RACINE = join(process.cwd(), "src", "app", "[locale]");
const indexable = (p: string) =>
  computeIndexability({
    pathRendered: `/fr${p}`,
    pathPattern: `/fr${p}`,
    section: p.split("/")[1] ?? null,
  }).indexable;

/** Exclues de `pages.xml` sans être hors index. */
const EXCLUES_MAIS_INDEXABLES = [
  "/glossaire", // déclarée dans son propre plan
  "/videos", // 404 tant qu'aucune vidéo n'est publiée, puis déclarée dans sitemap-videos.xml
];
/** `noindex` seulement tant qu'une date ou une clé n'est pas passée : la page peut s'ouvrir. */
const CONDITIONNELLES = ["/plan-du-site", "/ressources/barometre-ia-tpe-pme-2027", "/retrouvez"];
/** Adresses sans page, gardées au cas où une vieille ligne du relevé les porterait encore. */
const DISPARUES = ["/booking", "/reserver"];

/** `noindex` écrit au premier niveau de `metadata` ou du dernier `return` : sans condition. */
const SANS_CONDITION =
  /^(?:export const metadata.*|(?: {2}| {4})| {2}return \{.*)robots: \{ index: false/m;

/** Redirection permanente au premier niveau du composant de page : sans condition. */
const REDIRIGEE = /^ {2}permanentRedirect\(/m;

/** `noindex` posé par un `layout.tsx` parent, que la page ne remplace pas par des balises indexables. */
function noindexParLeGabarit(p: string, source: string): boolean {
  if (/index: true|buildProductMetadata/.test(source)) return false;
  for (let d = p; d !== "/" && d !== "."; d = dirname(d)) {
    const gabarit = join(RACINE, d, "layout.tsx");
    if (existsSync(gabarit) && SANS_CONDITION.test(readFileSync(gabarit, "utf8"))) return true;
  }
  return false;
}

function horsIndex(p: string): boolean {
  const source = readFileSync(join(RACINE, p, "page.tsx"), "utf8");
  return (
    SANS_CONDITION.test(source) ||
    REDIRIGEE.test(source) ||
    // Pages d'annonce : `noindex` écrit dans leur gabarit partagé.
    source.includes("buildPartenaireMetadata(") ||
    noindexParLeGabarit(p, source)
  );
}

function pagesStatiques(dossier = RACINE): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return /^[[(_]/.test(e.name) ? [] : pagesStatiques(join(dossier, e.name));
    return e.name === "page.tsx" ? [`/${relative(RACINE, dossier).replaceAll("\\", "/")}`] : [];
  });
}
const noindexReelles = pagesStatiques()
  .filter(horsIndex)
  .filter((p) => !CONDITIONNELLES.includes(p));

describe("liste des pages statiques hors index", () => {
  it("la lecture des pages voit bien les cas connus", () => {
    for (const p of ["/simulateur", "/design", "/recherche", "/carrieres/widget", "/mes-donnees"])
      expect(noindexReelles, p).toContain(p);
    // Gabarit parent, gabarit partagé, redirection.
    for (const p of ["/portail/mon-espace/documents", "/indeed", "/galerie/audits"])
      expect(noindexReelles, p).toContain(p);
    expect(noindexReelles).not.toContain("/journee-ia");
  });

  it("chaque page réelle en `noindex` ou redirigée sans condition est dite hors index", () => {
    expect(noindexReelles.filter(indexable)).toEqual([]);
  });

  it("chaque page exclue du plan est dite hors index, sauf les cas nommés", () => {
    expect(EXCLUDED_FROM_INDEX.filter(indexable).sort()).toEqual(EXCLUES_MAIS_INDEXABLES);
  });

  it("aucune entrée sans raison : page `noindex` ou redirigée, page exclue du plan, ou adresse disparue", () => {
    const raisons = new Set<string>([...noindexReelles, ...EXCLUDED_FROM_INDEX, ...DISPARUES]);
    expect([...NOINDEX_STATIC_PATHS].filter((p) => !raisons.has(p))).toEqual([]);
  });

  it("une page dite « redirigée » l'est vraiment, et toute page redirigée sans condition l'est dite", () => {
    const raison = (p: string) =>
      computeIndexability({ pathRendered: `/fr${p}`, pathPattern: `/fr${p}`, section: null })
        .reason;
    const dites = [...NOINDEX_STATIC_PATHS].filter(
      (p) => raison(p) === RAISONS_HORS_INDEX.redirigee,
    );
    // Redirigée par sa page, ou par une règle du site (`next.config.ts`, proxy, galerie).
    const parLeSite = lecteurDeRedirections();
    const parLaPage = pagesStatiques().filter((p) =>
      REDIRIGEE.test(readFileSync(join(RACINE, p, "page.tsx"), "utf8")),
    );
    expect(dites.length).toBeGreaterThan(5);
    expect(dites.filter((p) => !parLaPage.includes(p) && !parLeSite(`/fr${p}`))).toEqual([]);
    expect(parLaPage.filter((p) => !dites.includes(p))).toEqual([]);
  });

  it("« privée » : seulement des pages à connexion ou à jeton, et une page de contenu ne l'est jamais", () => {
    const privees = [...NOINDEX_STATIC_PATHS].filter(
      (p) =>
        computeIndexability({ pathRendered: `/fr${p}`, pathPattern: `/fr${p}`, section: null })
          .reason === RAISONS_HORS_INDEX.privee,
    );
    expect(privees).toContain("/portail/mon-espace");
    expect(privees).toContain("/appel/reporter");
    for (const p of ["/simulateur", "/design", "/recherche", "/indeed", "/carrieres/widget"])
      expect(privees).not.toContain(p);
  });

  it("pages servies sans /fr/ : elles existent, et sont hors index", () => {
    for (const p of PAGES_SANS_LANGUE_HORS_INDEX) {
      expect(existsSync(join(process.cwd(), "src", "app", p, "page.tsx")), p).toBe(true);
      const r = computeIndexability({ pathRendered: p, pathPattern: p, section: null });
      expect(r, p).toEqual({
        indexable: false,
        reason: p === "/maintenance" ? RAISONS_HORS_INDEX.fermee : RAISONS_HORS_INDEX.privee,
      });
    }
  });

  it("les pages publiques restent indexables", () => {
    for (const p of ["/journee-ia", "/tarifs", "/un-a-un", "/formations", ...CONDITIONNELLES])
      expect(indexable(p), p).toBe(true);
  });
});
