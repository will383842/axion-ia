/**
 * `NOINDEX_STATIC_PATHS` comparée aux pages réelles et à la liste des pages exclues du plan du site.
 * Périmée, elle faisait dire au Site Explorer (et au relevé « hors plan ») que `/simulateur`, `noindex`,
 * était indexable, donc à remettre au plan.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { EXCLUDED_FROM_INDEX } from "../sitemap";
import { computeIndexability, NOINDEX_STATIC_PATHS } from "@/server/site-explorer/indexability";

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

function pagesStatiques(dossier = RACINE): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return /^[[(_]/.test(e.name) ? [] : pagesStatiques(join(dossier, e.name));
    return e.name === "page.tsx" ? [`/${relative(RACINE, dossier).replaceAll("\\", "/")}`] : [];
  });
}
const noindexReelles = pagesStatiques()
  .filter((p) => SANS_CONDITION.test(readFileSync(join(RACINE, p, "page.tsx"), "utf8")))
  .filter((p) => !CONDITIONNELLES.includes(p));

describe("liste des pages statiques hors index", () => {
  it("la lecture des pages voit bien les cas connus", () => {
    for (const p of ["/simulateur", "/design", "/recherche", "/carrieres/widget", "/mes-donnees"])
      expect(noindexReelles, p).toContain(p);
    expect(noindexReelles).not.toContain("/journee-ia");
  });

  it("chaque page réelle en `noindex` sans condition est dite hors index", () => {
    expect(noindexReelles.filter(indexable)).toEqual([]);
  });

  it("chaque page exclue du plan est dite hors index, sauf les cas nommés", () => {
    expect(EXCLUDED_FROM_INDEX.filter(indexable).sort()).toEqual(EXCLUES_MAIS_INDEXABLES);
  });

  it("aucune entrée sans raison : page `noindex`, page exclue du plan, ou adresse disparue", () => {
    const raisons = new Set<string>([...noindexReelles, ...EXCLUDED_FROM_INDEX, ...DISPARUES]);
    expect([...NOINDEX_STATIC_PATHS].filter((p) => !raisons.has(p))).toEqual([]);
  });

  it("les pages publiques restent indexables", () => {
    for (const p of ["/journee-ia", "/tarifs", "/un-a-un", "/formations", ...CONDITIONNELLES])
      expect(indexable(p), p).toBe(true);
  });
});
