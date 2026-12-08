/**
 * Visites par page venues des moteurs et des IA (lot 31) — API Stats v2 de Plausible, lecture SEULE.
 * Clé et site lus dans l'environnement (`PLAUSIBLE_API_KEY`, `PLAUSIBLE_SITE_ID`) comme le fait déjà
 * `src/server/analytics/visites-ia.ts` ; objectif de conversion facultatif : `PLAUSIBLE_GOAL_CONVERSION`.
 * Absente, injoignable ou en erreur : « indisponible », jamais zéro. La clé ne sort jamais d'ici.
 */
import { REFERENTS_IA } from "@/lib/analytics/referents-ia-pur";

import { classerOrigine, cheminSeul } from "./referents";
import type {
  LignePageArrivee,
  LignePagePlausible,
  ResultatPagesArrivee,
  ResultatPlausible,
} from "./types";

type Env = Readonly<Record<string, string | undefined>>;
type Fetcheur = (url: string, init: RequestInit) => Promise<Response>;

export const PAGES_MAX_PLAUSIBLE = 200;
/** Lignes demandées à Plausible par requête ; autant de lignes reçues = réponse peut-être coupée. */
export const LIMITE_LIGNES_PLAUSIBLE = 1000;
const DELAI_MS = 5_000;
const NOMS_SOURCES = [
  "Google",
  "Bing",
  "ChatGPT",
  "Perplexity",
  "Claude",
  "Gemini",
  "Google Gemini",
  "Copilot",
  "Microsoft Copilot",
];
const DOMAINES = [...REFERENTS_IA.flatMap((ia) => ia.domaines), "bing.com/chat"];

interface Ligne {
  dimensions?: unknown;
  metrics?: unknown;
}
const lignes = (r: unknown): Ligne[] => (Array.isArray(r) ? (r as Ligne[]) : []);
const dim = (l: Ligne, i: number): string => {
  const d = Array.isArray(l.dimensions) ? l.dimensions[i] : undefined;
  return typeof d === "string" ? d : "";
};
const met = (l: Ligne, i: number): number => {
  const v = Array.isArray(l.metrics) ? l.metrics[i] : undefined;
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
};

/** Lignes `[page, source, référent]` (métrique : visites) → une ligne par page, triée par visites d'origine. */
export function agregerPages(
  rows: unknown,
  conversions: ReadonlyMap<string, number> | null,
): LignePagePlausible[] {
  const m = new Map<
    string,
    { google: number; bing: number; ia: number; parIA: Record<string, number> }
  >();
  for (const l of lignes(rows)) {
    const page = cheminSeul(dim(l, 0));
    const o = classerOrigine(dim(l, 1), dim(l, 2));
    if (!page || !o) continue;
    const c = m.get(page) ?? { google: 0, bing: 0, ia: 0, parIA: {} };
    const v = met(l, 0);
    if (o.origine === "ia" && o.ia) {
      c.ia += v;
      c.parIA[o.ia] = (c.parIA[o.ia] ?? 0) + v;
    } else if (o.origine === "google") c.google += v;
    else if (o.origine === "bing") c.bing += v;
    m.set(page, c);
  }
  return [...m.entries()]
    .map(([page, c]) => ({
      page,
      ...c,
      conversions: conversions ? (conversions.get(page) ?? 0) : null,
    }))
    .sort((a, b) => b.google + b.bing + b.ia - (a.google + a.bing + a.ia))
    .slice(0, PAGES_MAX_PLAUSIBLE);
}

/** Clé, identifiant du site et adresse de l'API : UNE seule lecture de la configuration Plausible. */
export interface ConfigPlausible {
  readonly cle: string;
  readonly site: string;
  readonly api: string;
}

/** `null` quand la clé ou l'identifiant du site manque (⇒ « indisponible », jamais zéro). */
export function configPlausible(env: Env = process.env): ConfigPlausible | null {
  const cle = env["PLAUSIBLE_API_KEY"];
  const site = env["PLAUSIBLE_SITE_ID"];
  if (!cle || !site) return null;
  const api = (env["NEXT_PUBLIC_PLAUSIBLE_API_URL"] ?? "https://plausible.axion-ia.com").replace(
    /\/+$/,
    "",
  );
  return { cle, site, api };
}

/** Réponse HTTP non réussie : le statut est gardé (un 404 veut dire « API v2 absente »). Jamais la clé ni le corps. */
export class ErreurHttpPlausible extends Error {
  constructor(readonly statut: number) {
    super(`http_${statut}`);
  }
}

/**
 * L'UNIQUE appel `POST /api/v2/query` du dépôt. Rend `results` tel que Plausible l'a envoyé
 * (`undefined` si la réponse n'en porte pas : à l'appelant de décider si c'est « vide » ou « illisible »).
 */
export async function interrogerPlausible(
  config: ConfigPlausible,
  corps: unknown,
  options: { readonly appel?: Fetcheur; readonly delaiMs?: number } = {},
): Promise<unknown> {
  const appel = options.appel ?? ((u, i) => fetch(u, i));
  const res = await appel(`${config.api}/api/v2/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${config.cle}`, "content-type": "application/json" },
    body: JSON.stringify(corps),
    signal: AbortSignal.timeout(options.delaiMs ?? DELAI_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new ErreurHttpPlausible(res.status);
  return ((await res.json()) as { results?: unknown }).results;
}

export async function lirePlausible(
  env: Env = process.env,
  appel: Fetcheur = (u, i) => fetch(u, i),
): Promise<ResultatPlausible> {
  const config = configPlausible(env);
  if (!config) return { statut: "indisponible", raison: "plausible_non_configure" };
  const site = config.site;
  const post = async (corps: unknown): Promise<unknown> =>
    (await interrogerPlausible(config, corps, { appel })) ?? [];
  try {
    const visites = await post({
      site_id: site,
      metrics: ["visits"],
      date_range: "7d",
      dimensions: ["event:page", "visit:source", "visit:referrer"],
      filters: [
        [
          "or",
          [
            ["is", "visit:source", NOMS_SOURCES, { case_sensitive: false }],
            ["contains", "visit:referrer", DOMAINES, { case_sensitive: false }],
            [
              "contains",
              "visit:source",
              ["chatgpt.com", "perplexity.ai", "claude.ai"],
              { case_sensitive: false },
            ],
          ],
        ],
      ],
      pagination: { limit: LIMITE_LIGNES_PLAUSIBLE, offset: 0 },
    });
    const objectif = env["PLAUSIBLE_GOAL_CONVERSION"];
    let conv: Map<string, number> | null = null;
    if (objectif) {
      const r = await post({
        site_id: site,
        metrics: ["events"],
        date_range: "7d",
        dimensions: ["event:page"],
        filters: [["is", "event:goal", [objectif]]],
        pagination: { limit: LIMITE_LIGNES_PLAUSIBLE, offset: 0 },
      });
      conv = new Map();
      for (const l of lignes(r)) {
        const p = cheminSeul(dim(l, 0));
        if (p) conv.set(p, (conv.get(p) ?? 0) + met(l, 0));
      }
    }
    return { statut: "ok", pages: agregerPages(visites, conv) };
  } catch {
    // Motif fixe : ni la clé, ni l'URL, ni le corps de la réponse.
    return { statut: "indisponible", raison: "plausible_injoignable" };
  }
}

// ── C7b : pages d'ARRIVÉE sur 28 jours (même module, même clé, même hôte que ci-dessus) ──────────

/** Source que Plausible donne aux visites sans référent. */
const SOURCE_DIRECTE = /^direct(\s*\/\s*none)?$/i;
/** Page de réservation dont on compte les passages (visiteurs ayant vu cette page pendant leur visite). */
export const PAGE_APPEL = "/fr/appel";

/**
 * Lignes `[page d'arrivée, source, référent]` (métrique : visites) → une ligne par page, triée par
 * visites. `versAppel` : visiteurs par page d'arrivée passés par /fr/appel, ou `null` si leur requête
 * n'a pas répondu (une page absente d'une réponse reçue vaut un vrai 0).
 */
export function agregerPagesArrivee(
  rows: unknown,
  versAppel: ReadonlyMap<string, number> | null,
): LignePageArrivee[] {
  const m = new Map<
    string,
    { google: number; bing: number; ia: number; direct: number; autres: number; total: number }
  >();
  for (const l of lignes(rows)) {
    const page = cheminSeul(dim(l, 0));
    if (!page) continue;
    const source = dim(l, 1).trim();
    const referent = dim(l, 2).trim();
    const o = classerOrigine(source, referent);
    const c = m.get(page) ?? { google: 0, bing: 0, ia: 0, direct: 0, autres: 0, total: 0 };
    const v = met(l, 0);
    if (o) c[o.origine] += v;
    else if (source === "" ? referent === "" : SOURCE_DIRECTE.test(source)) c.direct += v;
    else c.autres += v;
    c.total += v;
    m.set(page, c);
  }
  return [...m.entries()]
    .map(([page, c]) => ({ page, ...c, versAppel: versAppel ? (versAppel.get(page) ?? 0) : null }))
    .sort((a, b) => b.total - a.total)
    .slice(0, PAGES_MAX_PLAUSIBLE);
}

/**
 * Deux requêtes sur 28 jours : (1) `visit:entry_page × visit:source × visit:referrer`, SANS filtre
 * (le direct y est compris) ; (2) `visit:entry_page` en visiteurs, filtrée `event:page is /fr/appel`.
 * La (1) en échec → indisponible ; la (2) en échec → les arrivées restent, `versAppel` vaut `null`.
 */
export async function lirePagesArrivee28j(
  env: Env = process.env,
  appel: Fetcheur = (u, i) => fetch(u, i),
): Promise<ResultatPagesArrivee> {
  const config = configPlausible(env);
  if (!config) return { statut: "indisponible", raison: "plausible_non_configure" };
  const site = config.site;
  const post = async (corps: unknown): Promise<unknown> =>
    (await interrogerPlausible(config, corps, { appel })) ?? [];
  let arrivees: unknown;
  try {
    arrivees = await post({
      site_id: site,
      metrics: ["visits"],
      date_range: "28d",
      dimensions: ["visit:entry_page", "visit:source", "visit:referrer"],
      pagination: { limit: LIMITE_LIGNES_PLAUSIBLE, offset: 0 },
    });
  } catch {
    // Motif fixe : ni la clé, ni l'URL, ni le corps de la réponse.
    return { statut: "indisponible", raison: "plausible_injoignable" };
  }
  let versAppel: Map<string, number> | null = null;
  try {
    const r = await post({
      site_id: site,
      metrics: ["visitors"],
      date_range: "28d",
      dimensions: ["visit:entry_page"],
      filters: [["is", "event:page", [PAGE_APPEL]]],
      pagination: { limit: LIMITE_LIGNES_PLAUSIBLE, offset: 0 },
    });
    versAppel = new Map();
    for (const l of lignes(r)) {
      const p = cheminSeul(dim(l, 0));
      if (p) versAppel.set(p, (versAppel.get(p) ?? 0) + met(l, 0));
    }
  } catch {
    versAppel = null;
  }
  const brutes = lignes(arrivees);
  const distinctes = new Set(brutes.map((l) => cheminSeul(dim(l, 0))).filter(Boolean)).size;
  // Une coupe n'est jamais silencieuse : limite de lignes atteinte, ou plus de pages que PAGES_MAX.
  const tronque = brutes.length >= LIMITE_LIGNES_PLAUSIBLE || distinctes > PAGES_MAX_PLAUSIBLE;
  return { statut: "ok", pages: agregerPagesArrivee(arrivees, versAppel), tronque };
}

/** Les pages d'arrivée d'un instantané relu ; un ancien instantané (sans le champ) → indisponible, jamais 0. */
export function pagesArriveeDeLInstantane(instantane: unknown): ResultatPagesArrivee {
  const v =
    instantane && typeof instantane === "object"
      ? (instantane as { pagesArrivee28j?: unknown }).pagesArrivee28j
      : undefined;
  if (v && typeof v === "object" && "statut" in v) return v as ResultatPagesArrivee;
  return { statut: "indisponible", raison: "instantane_ancien" };
}
