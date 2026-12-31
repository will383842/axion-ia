/**
 * Visites par page venues des moteurs et des IA (lot 31) — API Stats v2 de Plausible, lecture SEULE.
 * Clé et site lus dans l'environnement (`PLAUSIBLE_API_KEY`, `PLAUSIBLE_SITE_ID`) comme le fait déjà
 * `src/server/analytics/visites-ia.ts` ; objectif de conversion facultatif : `PLAUSIBLE_GOAL_CONVERSION`.
 * Absente, injoignable ou en erreur : « indisponible », jamais zéro. La clé ne sort jamais d'ici.
 */
import { REFERENTS_IA } from "../adaptateur/axion-lib-analytics-referents-ia-pur";

import { classerOrigine, cheminSeul } from "./referents";
import type {
  JourObjectif,
  LigneObjectifArrivee,
  LignePageArrivee,
  LignePagePlausible,
  ResultatObjectifs,
  ResultatPagesArrivee,
  ResultatPlausible,
} from "./types";
import { codeEchecLecture } from "./cause-lecture";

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

// ── G1 : objectifs au PLURIEL × page d'arrivée × canal (même module, même clé, même hôte) ───────

/** Objectifs suivis au plus : chacun est une valeur de filtre, jamais une requête de plus. */
export const OBJECTIFS_MAX = 12;
/** Pages d'arrivée gardées (toutes lignes objectif confondues) dans l'instantané. */
export const LIGNES_OBJECTIFS_MAX = 300;

/**
 * Objectifs configurés : `PLAUSIBLE_GOALS` (noms séparés par des virgules), sinon l'objectif unique
 * historique `PLAUSIBLE_GOAL_CONVERSION`. Doublons et blancs retirés, ordre conservé, borné.
 */
export function listeObjectifs(env: Env = process.env): string[] {
  const brut = env["PLAUSIBLE_GOALS"] ?? env["PLAUSIBLE_GOAL_CONVERSION"] ?? "";
  const vus = new Set<string>();
  for (const n of brut.split(",")) {
    const nom = n.trim().slice(0, 100);
    if (nom) vus.add(nom);
  }
  return [...vus].slice(0, OBJECTIFS_MAX);
}

/** Lignes `[page d'arrivée, objectif, source]` (métrique : visiteurs) → une ligne par page × objectif. */
export function agregerObjectifs(
  rows: unknown,
  objectifs: readonly string[],
): LigneObjectifArrivee[] {
  const autorises = new Set(objectifs);
  const m = new Map<string, LigneObjectifArrivee>();
  for (const l of lignes(rows)) {
    const page = cheminSeul(dim(l, 0));
    const objectif = dim(l, 1);
    if (!page || !autorises.has(objectif)) continue;
    const source = dim(l, 2).trim();
    const o = classerOrigine(source, "");
    const v = met(l, 0);
    const cle = `${page}\u0000${objectif}`;
    const c = m.get(cle) ?? {
      page,
      objectif,
      google: 0,
      bing: 0,
      ia: 0,
      direct: 0,
      autres: 0,
      conversions: 0,
    };
    const n = { ...c, conversions: c.conversions + v };
    if (o) n[o.origine] += v;
    else if (source === "" || SOURCE_DIRECTE.test(source)) n.direct += v;
    else n.autres += v;
    m.set(cle, n);
  }
  return [...m.values()].sort(
    (a, b) =>
      b.conversions - a.conversions ||
      a.page.localeCompare(b.page) ||
      a.objectif.localeCompare(b.objectif),
  );
}

/** Lignes `[jour, objectif]` (métrique : visiteurs) → série par jour, bornée aux objectifs demandés. */
export function agregerJoursObjectifs(rows: unknown, objectifs: readonly string[]): JourObjectif[] {
  const autorises = new Set(objectifs);
  const m = new Map<string, JourObjectif>();
  for (const l of lignes(rows)) {
    const jour = dim(l, 0).slice(0, 10);
    const objectif = dim(l, 1);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !autorises.has(objectif)) continue;
    const cle = `${jour}\u0000${objectif}`;
    const c = m.get(cle) ?? { jour, objectif, conversions: 0 };
    m.set(cle, { ...c, conversions: c.conversions + met(l, 0) });
  }
  return [...m.values()].sort(
    (a, b) => a.jour.localeCompare(b.jour) || a.objectif.localeCompare(b.objectif),
  );
}

const JOURS_COURBE = 28;

/** Date `AAAA-MM-JJ` d'un instant, à l'heure de Paris. */
export function jourDeParis(t: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(t);
}

/** Les `n` jours se terminant à `fin` (inclus), du plus ancien au plus récent. Calcul en UTC sur la date seule. */
export function fenetreDeJours(fin: string, n: number = JOURS_COURBE): string[] {
  const f = new Date(`${fin}T00:00:00Z`).getTime();
  return Array.from({ length: n }, (_, i) =>
    new Date(f - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );
}

/**
 * Plausible n'envoie pas les jours sans visiteur : on les écrit à 0 (la donnée a bien été lue), pour
 * chaque objectif, afin que la courbe ait un point par jour de la fenêtre. Les jours hors fenêtre sont écartés.
 */
export function completerJoursObjectifs(
  jours: readonly JourObjectif[],
  objectifs: readonly string[],
  fenetre: readonly string[],
): JourObjectif[] {
  const lus = new Map(jours.map((j) => [`${j.jour}\u0000${j.objectif}`, j.conversions]));
  return fenetre.flatMap((jour) =>
    objectifs.map((objectif) => ({
      jour,
      objectif,
      conversions: lus.get(`${jour}\u0000${objectif}`) ?? 0,
    })),
  );
}

/**
 * Deux requêtes sur 28 jours, toutes deux filtrées `event:goal is <objectifs>` : (1) `visit:entry_page ×
 * event:goal × visit:source` ; (2) `time:day × event:goal`. Aucun objectif configuré → indisponible,
 * sans appel. La (1) en échec → indisponible ; la (2) en échec → les lignes restent, `jours` vaut `null`.
 */
export async function lireObjectifs28j(
  env: Env = process.env,
  appel: Fetcheur = (u, i) => fetch(u, i),
  maintenant: () => Date = () => new Date(),
): Promise<ResultatObjectifs> {
  const cle = env["PLAUSIBLE_API_KEY"];
  const site = env["PLAUSIBLE_SITE_ID"];
  if (!cle || !site) return { statut: "indisponible", raison: "plausible_non_configure" };
  const objectifs = listeObjectifs(env);
  if (objectifs.length === 0) return { statut: "indisponible", raison: "objectifs_non_configures" };
  const api = (env["NEXT_PUBLIC_PLAUSIBLE_API_URL"] ?? "https://plausible.axion-ia.com").replace(
    /\/+$/,
    "",
  );
  const post = async (corps: unknown): Promise<unknown> => {
    const res = await appel(`${api}/api/v2/query`, {
      method: "POST",
      headers: { authorization: `Bearer ${cle}`, "content-type": "application/json" },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(DELAI_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return ((await res.json()) as { results?: unknown }).results ?? [];
  };
  const filtres = [["is", "event:goal", objectifs]];
  let arrivees: unknown;
  try {
    arrivees = await post({
      site_id: site,
      metrics: ["visitors"],
      date_range: "28d",
      dimensions: ["visit:entry_page", "event:goal", "visit:source"],
      filters: filtres,
      pagination: { limit: LIMITE_LIGNES_PLAUSIBLE, offset: 0 },
    });
  } catch (err) {
    // Motif et détail fixes : ni la clé, ni l'URL, ni le corps de la réponse.
    return {
      statut: "indisponible",
      raison: "plausible_injoignable",
      detail: codeEchecLecture(err),
    };
  }
  let jours: JourObjectif[] | null = null;
  try {
    const fenetre = fenetreDeJours(jourDeParis(maintenant()));
    const r = await post({
      site_id: site,
      metrics: ["visitors"],
      date_range: [fenetre[0], fenetre[fenetre.length - 1]],
      dimensions: ["time:day", "event:goal"],
      filters: filtres,
      pagination: { limit: LIMITE_LIGNES_PLAUSIBLE, offset: 0 },
    });
    jours = completerJoursObjectifs(agregerJoursObjectifs(r, objectifs), objectifs, fenetre);
  } catch {
    jours = null;
  }
  const brutes = lignes(arrivees);
  const toutes = agregerObjectifs(arrivees, objectifs);
  const tronque = brutes.length >= LIMITE_LIGNES_PLAUSIBLE || toutes.length > LIGNES_OBJECTIFS_MAX;
  return {
    statut: "ok",
    objectifs,
    lignes: toutes.slice(0, LIGNES_OBJECTIFS_MAX),
    jours,
    tronque,
  };
}

/** Les objectifs d'un instantané relu ; absent (éteint ou ancien) → indisponible, jamais 0. */
export function objectifsDeLInstantane(instantane: unknown): ResultatObjectifs {
  const v =
    instantane && typeof instantane === "object"
      ? (instantane as { objectifs28j?: unknown }).objectifs28j
      : undefined;
  if (v && typeof v === "object" && "statut" in v) return v as ResultatObjectifs;
  return { statut: "indisponible", raison: "objectifs_non_releves" };
}

/**
 * Client de requête nu pour les autres lectures Plausible (R18) : même clé, même hôte et même
 * adresse d'API que ci-dessus. `null` si non configuré ; lève `http_<statut>` sinon.
 */
export function clientPlausible(
  env: Env,
  appel: Fetcheur,
): { site: string; post: (corps: unknown) => Promise<unknown> } | null {
  const cle = env["PLAUSIBLE_API_KEY"];
  const site = env["PLAUSIBLE_SITE_ID"];
  if (!cle || !site) return null;
  const api = (env["NEXT_PUBLIC_PLAUSIBLE_API_URL"] ?? "https://plausible.axion-ia.com").replace(
    /\/+$/,
    "",
  );
  const post = async (corps: unknown): Promise<unknown> => {
    const res = await appel(`${api}/api/v2/query`, {
      method: "POST",
      headers: { authorization: `Bearer ${cle}`, "content-type": "application/json" },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(DELAI_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return ((await res.json()) as { results?: unknown }).results ?? [];
  };
  return { site, post };
}
