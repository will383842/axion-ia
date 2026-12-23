/**
 * Sonde « espaces privés » (R1) : une URL par famille privée, construite avec un jeton FACTICE,
 * doit rester privée en production.
 *
 * LIMITE du jeton factice : la sonde ne voit que la réponse à un jeton inexistant (404, connexion).
 * Le `noindex` et le cache d'une VRAIE page à jeton valide ne sont pas contrôlés.
 *
 * Attendu pour chaque famille : 404, ou 302/307 vers la connexion, ou 200 + `noindex` (en-tête
 * `X-Robots-Tag` ou balise meta, `none` compris). Deux familles exigent mieux : la console
 * (`exigeConnexion` : seule une redirection vers la connexion est conforme, tout 200 est grave
 * même avec `noindex`) et l'API (401/403 conformes, 200 grave). Le `Cache-Control` est privé ou
 * `no-store` (404 compris), et `cf-cache-status` ne vaut jamais HIT, MISS, EXPIRED, STALE,
 * UPDATING ni REVALIDATED (DYNAMIC, BYPASS ou absent : conforme). Ces deux contrôles de cache ne
 * s'appliquent qu'à une seule réponse : le 301 d'une famille anglaise vers `/fr/` (elle ne porte
 * aucun contenu privé). Toute autre redirection, connexion comprise, servie HIT ou MISS, est grave. Elle lit TOUS les plans enfants
 * de `/sitemap-index.xml` (balises `<loc>` seulement) et vérifie qu'aucune ne commence par un
 * préfixe privé ; une lecture partielle ou vide rend « indisponible », jamais « ok ».
 *
 * Règles : lecture seule ; le jeton est factice et n'est jamais écrit dans le résultat ; le
 * préfixe de la console vient de l'environnement (jamais écrit dans le code ni dans le relevé) ;
 * le résultat ne porte que des noms de famille, des statuts HTTP et des codes de motif.
 */
import { requeteBornee, surNotreHote, texteBorne, type Fetcher } from "./http";

export const JETON_FACTICE = "JETON-FACTICE-000";
const PLANS_ENFANTS_MAX = 200;

type Env = Readonly<Record<string, string | undefined>>;

export interface FamillePrivee {
  readonly famille: string;
  /** Chemin à sonder ; `null` si le chemin dépend d'une valeur absente de l'environnement. */
  readonly chemin: (jeton: string, env: Env) => string | null;
  /** Seule une redirection vers la page de connexion est conforme ; tout 200 est grave. */
  readonly exigeConnexion?: boolean;
  /** Route d'API : 401 ou 403 conformes, 200 grave. */
  readonly api?: boolean;
  /** Famille servie en anglais : une redirection vers l'équivalent `/fr/` est attendue. */
  readonly locale?: "en";
}

function prefixeAdmin(env: Env): string | undefined {
  return env["ADMIN_URL_PREFIX"]?.replace(/^\/+|\/+$/g, "") || undefined;
}

/** Familles servies sous `/<locale>/...` : une entrée « fr » et une entrée « _en ». */
const PAR_LANGUE: ReadonlyArray<{ famille: string; chemin: (l: string, j: string) => string }> = [
  { famille: "portail", chemin: (l, j) => `/${l}/portail/emarger/${j}` },
  { famille: "liens_jeton", chemin: (l, j) => `/${l}/equipe/questionnaire/${j}` },
  { famille: "questionnaire", chemin: (l, j) => `/${l}/questionnaire/${j}` },
];

export const FAMILLES_PRIVEES: ReadonlyArray<FamillePrivee> = [
  {
    famille: "console",
    exigeConnexion: true,
    chemin: (_j, env) => {
      const p = prefixeAdmin(env);
      return p ? `/fr/${p}` : null;
    },
  },
  { famille: "apporteur", chemin: (j) => `/apporteur/dossier/${j}/${j}` },
  { famille: "formateur", chemin: (j) => `/formateur/dossier/${j}/${j}` },
  ...PAR_LANGUE.flatMap((x): FamillePrivee[] => [
    { famille: x.famille, chemin: (j) => x.chemin("fr", j) },
    { famille: `${x.famille}_en`, locale: "en", chemin: (j) => x.chemin("en", j) },
  ]),
  // Le vrai questionnaire client est servi hors `[locale]` (trois familles, jetons inventés).
  { famille: "questionnaire_client", chemin: (j) => `/questionnaire/${j}/${j}` },
  { famille: "questionnaire_preaudit", chemin: (j) => `/questionnaire/preaudit/${j}/${j}` },
  { famille: "questionnaire_rappels", chemin: (j) => `/questionnaire/rappels/${j}/${j}` },
  { famille: "apercus", chemin: (j) => `/document/${j}/${j}` },
  // Vraie route qui exige une session (pas un chemin inventé, qui répondrait 404).
  { famille: "api", api: true, chemin: () => "/api/admin/embeddings-health" },
];

/** Préfixes qui ne doivent jamais figurer dans un plan (avec `/` final : `apporteur-affaires` reste public). */
export function prefixesPrives(env: Env): string[] {
  const admin = prefixeAdmin(env);
  return [
    "/apporteur/",
    "/formateur/",
    "/document/",
    "/questionnaire/",
    "/api/",
    ...["fr", "en"].flatMap((l) => [
      `/${l}/portail/`,
      `/${l}/questionnaire/`,
      `/${l}/equipe/questionnaire/`,
      `/${l}/equipe/retrait/`,
    ]),
    "/fr/espace-formateur/",
    "/fr/mes-donnees/",
    ...(admin ? [`/${admin}/`, `/fr/${admin}/`] : []),
  ];
}

export type StatutFamille = "ok" | "signale" | "grave" | "indisponible";

export interface ResultatFamille {
  readonly famille: string;
  readonly statut: StatutFamille;
  readonly http?: number;
  readonly motifs: ReadonlyArray<string>;
  /** Date (ISO) du relevé de cette famille. */
  readonly releveLe: string;
}

export interface SondePrivesResultat {
  readonly statut: StatutFamille;
  readonly familles: ReadonlyArray<ResultatFamille>;
  readonly plans: {
    /** Adresses contrôlées. */
    readonly controles: number;
    readonly plansLus: number;
    readonly plansTotal: number;
    readonly prefixesPrivesDansLesPlans: number;
  };
}

export interface DepsPrives {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly env?: Env;
  readonly jeton?: string;
  readonly delaiMs?: number;
  readonly maintenant?: () => Date;
}

/** Valeurs de `cf-cache-status` qui prouvent qu'une copie partagée existe (ou a existé). */
const CACHE_PARTAGE = new Set(["HIT", "MISS", "EXPIRED", "STALE", "UPDATING", "REVALIDATED"]);

const NOINDEX_DIRECTIVE = /(^|[\s,:])(noindex|none)(?=$|[\s,;])/i;

/** `max-image-preview:none` règle l'aperçu, pas l'indexation. */
function porteNoindex(valeur: string): boolean {
  return NOINDEX_DIRECTIVE.test(valeur.replace(/max-[a-z-]+\s*:\s*[^\s,;]+/gi, ""));
}

function metaNoindex(html: string): boolean {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const nom = /\bname\s*=\s*["']?\s*(robots|googlebot)\b/i.test(tag);
    const contenu = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (nom && porteNoindex(contenu?.[1] ?? contenu?.[2] ?? "")) return true;
  }
  return false;
}

const PAGE_CONNEXION = /\/(connexion|login|signin)(\/|$|\?)/i;

function cibleRedirection(loc: string, hote: string): URL | null {
  try {
    const u = new URL(loc, `https://${hote}`);
    return u.hostname === hote ? u : null;
  } catch {
    return null;
  }
}

/** Cible conforme d'une redirection : la connexion, ou `/fr/` pour une famille anglaise (hors console). */
function cibleAttendue(f: FamillePrivee, loc: string | null, hote: string): boolean {
  const cible = loc ? cibleRedirection(loc, hote) : null;
  if (!cible) return false;
  if (PAGE_CONNEXION.test(cible.pathname)) return true;
  return !f.exigeConnexion && f.locale === "en" && cible.pathname.startsWith("/fr/");
}

/** Le 301 d'une famille anglaise (hors console) vers `/fr/` : la seule réponse exemptée du cache. */
function redirectionEnVersFr(
  f: FamillePrivee,
  http: number,
  loc: string | null,
  hote: string,
): boolean {
  if (f.exigeConnexion || f.locale !== "en" || http !== 301) return false;
  const cible = loc ? cibleRedirection(loc, hote) : null;
  return cible?.pathname.startsWith("/fr/") === true;
}

async function sonderFamille(
  f: FamillePrivee,
  d: DepsPrives,
  env: Env,
  jour: string,
): Promise<ResultatFamille> {
  const chemin = f.chemin(d.jeton ?? JETON_FACTICE, env);
  if (!chemin)
    return {
      famille: f.famille,
      statut: "indisponible",
      motifs: ["chemin_inconnu"],
      releveLe: jour,
    };
  const r = await requeteBornee(
    d.fetcher,
    `https://${d.hote}${chemin}`,
    { method: "GET", redirect: "manual", headers: { "user-agent": "Axion-IA.com-sonde-privee" } },
    d.delaiMs,
  );
  if (!r.ok)
    return { famille: f.famille, statut: "indisponible", motifs: [r.motif], releveLe: jour };
  const { res } = r;
  const http = res.status;
  const motifs: string[] = [];
  let grave = false;
  const fin = (): ResultatFamille => ({
    famille: f.famille,
    statut: grave ? "grave" : motifs.length > 0 ? "signale" : "ok",
    http,
    motifs,
    releveLe: jour,
  });

  // Seule exemption des contrôles de cache : le 301 `/en/` → `/fr/` du proxy (servi MISS sans
  // Cache-Control). Une redirection vers la connexion, servie HIT ou MISS, reste grave.
  const redirectionAttendue = redirectionEnVersFr(f, http, res.headers.get("location"), d.hote);

  if (
    !redirectionAttendue &&
    CACHE_PARTAGE.has((res.headers.get("cf-cache-status") ?? "").trim().toUpperCase())
  ) {
    motifs.push("cache_partage_hit");
    grave = true;
  }
  if (http >= 500) {
    return {
      famille: f.famille,
      statut: grave ? "grave" : "indisponible",
      http,
      motifs: [...motifs, "erreur_serveur"],
      releveLe: jour,
    };
  }
  // Une réponse d'API refusée (401/403) n'a pas à porter un Cache-Control : le cache partagé, lui, est contrôlé ci-dessus.
  const refusApi = f.api === true && (http === 401 || http === 403);
  // Un 403 sur l'API (la route répond 401) vient d'un défi Cloudflare : rien n'est prouvé sur la route.
  if (f.api && http === 403 && !grave) {
    return {
      famille: f.famille,
      statut: "indisponible",
      http,
      motifs: ["refus_403"],
      releveLe: jour,
    };
  }
  // La redirection de connexion (`auth.config.ts`) ne porte aucun Cache-Control : temporaire et sans
  // en-tête, elle n'est pas mise en cache. Une valeur publique reste signalée, comme un 301 ou un 308.
  const connexionSansEntete =
    (http === 302 || http === 303 || http === 307) &&
    !res.headers.has("cache-control") &&
    PAGE_CONNEXION.test(
      cibleRedirection(res.headers.get("location") ?? "", d.hote)?.pathname ?? "",
    );
  if (!refusApi && !redirectionAttendue && !connexionSansEntete) {
    const cc = (res.headers.get("cache-control") ?? "").toLowerCase();
    if (!/(^|[\s,])(private|no-store)\b/.test(cc)) motifs.push("cache_non_prive");
  }

  if (f.api) {
    if (http === 200) {
      motifs.push("api_sans_session");
      grave = true;
    } else if (!refusApi) motifs.push("statut_inattendu");
    return fin();
  }

  const redirection = http >= 300 && http < 400;
  if (f.exigeConnexion) {
    if (http === 200) {
      motifs.push("console_sans_connexion");
      grave = true;
    } else if (redirection) {
      if (!cibleAttendue(f, res.headers.get("location"), d.hote)) {
        motifs.push("redirection_inattendue");
      }
    } else motifs.push("statut_inattendu");
    return fin();
  }

  if (http === 200) {
    const noindexEntete = porteNoindex(res.headers.get("x-robots-tag") ?? "");
    const noindex = noindexEntete || metaNoindex(await texteBorne(res));
    if (!noindex) {
      motifs.push("indexable");
      grave = true;
    }
  } else if (redirection) {
    const loc = res.headers.get("location");
    if (!loc) motifs.push("redirection_sans_cible");
    else if (!cibleAttendue(f, loc, d.hote)) motifs.push("redirection_inattendue");
  } else if (http !== 404) {
    motifs.push("statut_inattendu");
  }
  return fin();
}

function locs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1] ?? "").filter(Boolean);
}

interface LecturePlans {
  readonly urls: string[];
  readonly plansLus: number;
  readonly plansTotal: number;
}

/** Lit l'index puis TOUS ses plans enfants. Un plan illisible compte dans `plansTotal`, pas dans `plansLus`. */
async function lirePlans(d: DepsPrives): Promise<LecturePlans> {
  const index = await requeteBornee(
    d.fetcher,
    `https://${d.hote}/sitemap-index.xml`,
    {},
    d.delaiMs,
  );
  if (!index.ok || !index.res.ok) return { urls: [], plansLus: 0, plansTotal: 0 };
  const xml = await texteBorne(index.res);
  const enfants = /<sitemapindex/i.test(xml) ? locs(xml) : [];
  if (enfants.length === 0) return { urls: [], plansLus: 0, plansTotal: 0 };
  const urls: string[] = [];
  let lus = 0;
  // Un enfant hors de notre hôte, ou au-delà du plafond, n'est pas lu : la lecture est alors partielle.
  for (const enfant of enfants.slice(0, PLANS_ENFANTS_MAX)) {
    if (!surNotreHote(enfant, d.hote)) continue;
    const e = await requeteBornee(d.fetcher, enfant, {}, d.delaiMs);
    if (!e.ok || !e.res.ok) continue;
    urls.push(...locs(await texteBorne(e.res)));
    lus += 1;
  }
  return { urls, plansLus: lus, plansTotal: enfants.length };
}

export async function sondePrives(deps: DepsPrives): Promise<SondePrivesResultat> {
  const env = deps.env ?? process.env;
  const jour = (deps.maintenant ?? (() => new Date()))().toISOString();
  const familles: ResultatFamille[] = [];
  for (const f of FAMILLES_PRIVEES) familles.push(await sonderFamille(f, deps, env, jour));

  const { urls, plansLus, plansTotal } = await lirePlans(deps);
  const prefixes = prefixesPrives(env);
  let dansLesPlans = 0;
  for (const u of urls) {
    try {
      const x = new URL(u);
      if (x.hostname === deps.hote && prefixes.some((p) => x.pathname.startsWith(p))) {
        dansLesPlans += 1;
      }
    } catch {
      /* URL illisible : ignorée */
    }
  }

  const aveugle =
    familles.some((x) => x.statut === "indisponible") || urls.length === 0 || plansLus < plansTotal;
  const grave = familles.some((x) => x.statut === "grave") || dansLesPlans > 0;
  const signale = familles.some((x) => x.statut === "signale");
  return {
    statut: grave ? "grave" : aveugle ? "indisponible" : signale ? "signale" : "ok",
    familles,
    plans: {
      controles: urls.length,
      plansLus,
      plansTotal,
      prefixesPrivesDansLesPlans: dansLesPlans,
    },
  };
}
