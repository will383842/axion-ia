/**
 * Chargeur du catalogue des cas concrets. SERVEUR SEULEMENT.
 *
 * Le fichier pèse près de 2 Mo : il ne doit jamais partir dans le JavaScript du navigateur. `server-only` casse la
 * construction si un composant client importe ce module (garde : `__tests__/catalogue-jamais-au-navigateur.spec.ts`).
 * Les pages qui listent des cas ne passent que les champs d'une carte (`liste.ts`, `versCarte`).
 *
 * Validation au chargement (une fois par processus) : schéma strict, identifiants et adresses uniques, cas voisins
 * existants. Un catalogue invalide lève une erreur lisible : la page ne se construit pas avec des données fausses.
 */
import "server-only";

import { schemaCas, schemaRedirection, type CasConcret, type RedirectionCas } from "./types";

/*
 * `require` et non `import` : avec `import`, TypeScript déduit le type des 621 objets du fichier (2 Mo) à chaque
 * contrôle de types, pour rien puisque le schéma les valide ici. `require` rend `unknown` : seul le schéma fait foi.
 * Le chemin est relatif et littéral : le bundler du serveur l'embarque, comme un import.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const catalogueBrut: unknown = require("../../content/cas-concrets/catalogue-cas-concrets.json");
const redirectionsBrutes: unknown = require("../../content/cas-concrets/redirections.json");
/* eslint-enable @typescript-eslint/no-require-imports */

/** Branche et commit de `axion-plans-prive` d'où viennent les deux fichiers copiés. */
export const SOURCE_CATALOGUE = {
  depot: "will383842/axion-plans-prive",
  branche: "guide-conviction-v2",
  commit: "3db4e3764",
  dossier: "guide/v2/cas/final",
  copieLe: "2026-12-22",
} as const;

export class CatalogueInvalideError extends Error {
  constructor(public readonly defauts: ReadonlyArray<string>) {
    super(
      `Catalogue des cas concrets invalide (${defauts.length} défaut(s)) :\n- ${defauts.slice(0, 20).join("\n- ")}`,
    );
    this.name = "CatalogueInvalideError";
  }
}

/** Valide un catalogue brut. Rend les cas typés, ou lève `CatalogueInvalideError` avec tous les défauts. */
export function validerCatalogue(brut: unknown): ReadonlyArray<CasConcret> {
  if (!Array.isArray(brut)) throw new CatalogueInvalideError(["le catalogue n'est pas un tableau"]);
  const defauts: string[] = [];
  const cas: CasConcret[] = [];
  brut.forEach((entree: unknown, i) => {
    const lu = schemaCas.safeParse(entree);
    if (lu.success) {
      cas.push(lu.data);
      return;
    }
    const nom =
      typeof entree === "object" && entree !== null && "id" in entree
        ? String((entree as { id: unknown }).id)
        : `n° ${i + 1}`;
    for (const p of lu.error.issues) defauts.push(`${nom} · ${p.path.join(".")} : ${p.message}`);
  });
  const vus = { id: new Map<string, string>(), slug: new Map<string, string>() };
  for (const c of cas) {
    if (vus.id.has(c.id)) defauts.push(`${c.id} · identifiant en double`);
    vus.id.set(c.id, c.id);
    const deja = vus.slug.get(c.slug);
    if (deja) defauts.push(`${c.id} · adresse « ${c.slug} » déjà prise par ${deja}`);
    vus.slug.set(c.slug, c.id);
  }
  for (const c of cas) {
    for (const v of c.cas_voisins) {
      if (!vus.id.has(v)) defauts.push(`${c.id} · cas voisin inconnu : ${v}`);
      if (v === c.id) defauts.push(`${c.id} · se cite lui-même comme voisin`);
    }
  }
  if (defauts.length > 0) throw new CatalogueInvalideError(defauts);
  return cas;
}

/** Valide la table des renvois : chaque cas d'accueil existe, aucun ancien identifiant n'est un cas en vie. */
export function validerRedirections(
  brut: unknown,
  cas: ReadonlyArray<CasConcret>,
): ReadonlyArray<RedirectionCas> {
  if (!Array.isArray(brut))
    throw new CatalogueInvalideError(["la table des renvois n'est pas un tableau"]);
  const ids = new Set(cas.map((c) => c.id));
  const defauts: string[] = [];
  const lignes: RedirectionCas[] = [];
  const anciens = new Set<string>();
  brut.forEach((entree: unknown, i) => {
    const lu = schemaRedirection.safeParse(entree);
    if (!lu.success) {
      for (const p of lu.error.issues)
        defauts.push(`renvoi n° ${i + 1} · ${p.path.join(".")} : ${p.message}`);
      return;
    }
    const r = lu.data;
    if (anciens.has(r.ancien)) defauts.push(`renvoi ${r.ancien} · en double`);
    anciens.add(r.ancien);
    if (ids.has(r.ancien))
      defauts.push(`renvoi ${r.ancien} · cet identifiant est un cas du catalogue`);
    lignes.push(r);
  });
  for (const r of lignes) {
    if (r.accueil !== null && !ids.has(r.accueil) && !anciens.has(r.accueil))
      defauts.push(`renvoi ${r.ancien} · cas d'accueil inconnu : ${r.accueil}`);
  }
  if (defauts.length > 0) throw new CatalogueInvalideError(defauts);
  return lignes;
}

interface Catalogue {
  cas: ReadonlyArray<CasConcret>;
  parId: ReadonlyMap<string, CasConcret>;
  parSlug: ReadonlyMap<string, CasConcret>;
  redirections: ReadonlyArray<RedirectionCas>;
}

let memo: Catalogue | null = null;

function charger(): Catalogue {
  if (memo) return memo;
  const cas = validerCatalogue(catalogueBrut);
  memo = {
    cas,
    parId: new Map(cas.map((c) => [c.id, c])),
    parSlug: new Map(cas.map((c) => [c.slug, c])),
    redirections: validerRedirections(redirectionsBrutes, cas),
  };
  return memo;
}

/** Tous les cas du catalogue, PUBLIÉS OU NON. Pour l'affichage public, passer par `publication.ts`. */
export function tousLesCas(): ReadonlyArray<CasConcret> {
  return charger().cas;
}

export function casParId(id: string): CasConcret | null {
  return charger().parId.get(id) ?? null;
}

export function casParSlug(slug: string): CasConcret | null {
  return charger().parSlug.get(slug) ?? null;
}

export function toutesLesRedirections(): ReadonlyArray<RedirectionCas> {
  return charger().redirections;
}
