/**
 * Lecture horaire de l'API GraphQL Analytics de Cloudflare (P-obs-6) : erreurs 5xx et 404, taux de
 * HIT du cache et passages des robots, par heure et par hôte.
 *
 * - ÉTEINT par défaut : seul `EXPLORATION_HORAIRE_ENABLED === "true"` l'allume. Drapeau, jeton
 *   `CLOUDFLARE_ANALYTICS_TOKEN` ou zone absents : `{ statut: "inactif" }`, aucun appel. Jamais de
 *   repli sur le jeton de purge (`CLOUDFLARE_API_TOKEN`).
 * - Lecture SEULE, en agrégats : ni adresse IP ni chemin demandés ; le user-agent est classé puis
 *   jeté. Refus, quota ou panne : `{ statut: "indisponible" }`, sans nouvelle tentative et sans
 *   écho du corps de la réponse.
 * - UNE requête par heure finie (24 au plus). Une heure tronquée n'est pas rendue : elle est
 *   comptée dans `incomplets`. Une heure en échec ne fait pas perdre les autres ; un refus du jeton
 *   ou un quota atteint arrête la lecture (les heures déjà lues sont gardées).
 * - Taux de HIT : part des requêtes servies par le cache au sens de Cloudflare (`hit`, `stale`,
 *   `updating`, `revalidated`).
 * - Les nœuds « Adaptive » sont échantillonnés : les nombres sont des estimations, et les robots
 *   sont « déclarés » (user-agent), non vérifiés.
 */
import { classerRobotExploration, JETONS_MOTEURS } from "../exploration/robots";
import { URL_GRAPHQL_CLOUDFLARE } from "../geo/robots-cloudflare";
import { ROBOTS_IA } from "../geo/robots-ia";

const DELAI_MS = 20_000;
const LIMITE_LIGNES = 10_000;
const HEURES_MAX = 24;
const HEURE_MS = 3_600_000;
/** Statuts de cache comptés comme servis par le cache (définition du taux de HIT de Cloudflare). */
const STATUTS_SERVIS_PAR_LE_CACHE = new Set(["hit", "stale", "updating", "revalidated"]);

// `userAgent_like` est sensible à la casse : chaque jeton est posé tel quel ET en minuscules.
// Jetons issus de listes fermées de constantes : sûrs à poser dans le texte de la requête.
const FILTRE_ROBOTS = [
  ...new Set(
    ["Googlebot", ...JETONS_MOTEURS.map((m) => m.jeton), ...ROBOTS_IA.map((r) => r.jeton)].flatMap(
      (j) => [j, j.toLowerCase()],
    ),
  ),
]
  .map((j) => `{userAgent_like:"%${j}%"}`)
  .join(",");

const groupes = (alias: string, filtre: string, dimension: string): string =>
  `${alias}:httpRequestsAdaptiveGroups(limit:${LIMITE_LIGNES},filter:{datetime_geq:$debut,datetime_lt:$fin,requestSource:"eyeball"${filtre}},orderBy:[count_DESC]){count dimensions{clientRequestHTTPHost ${dimension}}}`;

export const REQUETE_HORAIRE = `query($zone:string,$debut:Time,$fin:Time){viewer{zones(filter:{zoneTag:$zone}){${[
  groupes(
    "codes",
    ",OR:[{edgeResponseStatus_geq:500},{edgeResponseStatus:404}]",
    "edgeResponseStatus",
  ),
  groupes("cache", "", "cacheStatus"),
  groupes("robots", `,OR:[${FILTRE_ROBOTS}]`, "userAgent"),
].join(" ")}}}}`;

export interface LigneHoraire {
  /** Début de l'heure, ISO 8601 UTC. */
  readonly heure: string;
  readonly hote: string;
  readonly requetes: number;
  readonly erreurs5xx: number;
  readonly erreurs404: number;
  /** Part des requêtes servies par le cache (0 à 1) ; `null` si aucune requête lue. */
  readonly tauxHit: number | null;
  readonly robots: Readonly<Record<string, number>>;
}

export type CollecteHoraire =
  | {
      readonly statut: "ok";
      readonly lignes: readonly LigneHoraire[];
      /** Heures écartées parce qu'une réponse atteignait la limite de lignes. */
      readonly incomplets: number;
      readonly heuresIncompletes: readonly string[];
      /** Heures réellement lues (une heure lue sans ligne = aucun trafic). */
      readonly heuresLues: readonly string[];
      readonly heuresEnEchec: readonly string[];
    }
  | { readonly statut: "inactif" | "indisponible"; readonly raison: string };

export interface DepsAnalytiqueHoraire {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchFn?: typeof fetch;
  readonly maintenant?: () => Date;
  /** Nombre d'heures finies à lire (1 par défaut, 24 au plus). */
  readonly heures?: number;
}

interface Groupe {
  readonly count?: unknown;
  readonly dimensions?: Record<string, unknown>;
}

interface Zone {
  readonly codes: readonly Groupe[];
  readonly cache: readonly Groupe[];
  readonly robots: readonly Groupe[];
}

type LectureHeure =
  | { readonly ok: true; readonly zone: Zone }
  /** `fatal` : inutile de demander les heures suivantes. */
  | { readonly ok: false; readonly raison: string; readonly fatal?: boolean };

const PANNE = "Cloudflare ne répond pas pour le moment.";

const enHeure = (ms: number): string => new Date(ms).toISOString().replace(".000Z", "Z");

async function lireHeure(
  variables: { zone: string; debut: string; fin: string },
  jeton: string,
  fetchFn: typeof fetch,
): Promise<LectureHeure> {
  const res = await fetchFn(URL_GRAPHQL_CLOUDFLARE, {
    method: "POST",
    headers: { authorization: `Bearer ${jeton}`, "content-type": "application/json" },
    body: JSON.stringify({ query: REQUETE_HORAIRE, variables }),
    signal: AbortSignal.timeout(DELAI_MS),
    cache: "no-store",
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        fatal: true,
        raison: "Le jeton Cloudflare n'a pas le droit Analytics:Read.",
      };
    }
    if (res.status === 429) {
      return { ok: false, fatal: true, raison: "Quota de lecture Cloudflare atteint." };
    }
    return { ok: false, raison: PANNE };
  }
  const json = (await res.json()) as {
    data?: { viewer?: { zones?: Array<Partial<Zone>> } };
    errors?: unknown[] | null;
  };
  if (Array.isArray(json.errors) && json.errors.length > 0) {
    return { ok: false, raison: "Cloudflare a refusé la requête de statistiques." };
  }
  const zone = json.data?.viewer?.zones?.[0];
  if (!Array.isArray(zone?.codes) || !Array.isArray(zone.cache) || !Array.isArray(zone.robots)) {
    return { ok: false, raison: "Réponse de Cloudflare inattendue." };
  }
  return { ok: true, zone: { codes: zone.codes, cache: zone.cache, robots: zone.robots } };
}

interface Cumul {
  requetes: number;
  hits: number;
  erreurs5xx: number;
  erreurs404: number;
  robots: Record<string, number>;
}

function agreger(heure: string, zone: Zone): LigneHoraire[] {
  const parHote = new Map<string, Cumul>();
  const ajouter = (
    liste: readonly Groupe[],
    poser: (c: Cumul, n: number, d: Record<string, unknown>) => void,
  ): void => {
    for (const g of liste) {
      const n = typeof g?.count === "number" ? g.count : 0;
      const hote = String(g?.dimensions?.["clientRequestHTTPHost"] ?? "").toLowerCase();
      if (n <= 0 || hote === "") continue;
      let c = parHote.get(hote);
      if (!c) {
        c = { requetes: 0, hits: 0, erreurs5xx: 0, erreurs404: 0, robots: {} };
        parHote.set(hote, c);
      }
      poser(c, n, g.dimensions ?? {});
    }
  };
  ajouter(zone.cache, (c, n, d) => {
    c.requetes += n;
    if (STATUTS_SERVIS_PAR_LE_CACHE.has(String(d["cacheStatus"]).toLowerCase())) c.hits += n;
  });
  ajouter(zone.codes, (c, n, d) => {
    const code = Number(d["edgeResponseStatus"]);
    if (code >= 500 && code <= 599) c.erreurs5xx += n;
    else if (code === 404) c.erreurs404 += n;
  });
  ajouter(zone.robots, (c, n, d) => {
    const robot = classerRobotExploration(String(d["userAgent"] ?? ""));
    if (robot) c.robots[robot] = (c.robots[robot] ?? 0) + n;
  });
  return [...parHote.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hote, c]) => ({
      heure,
      hote,
      requetes: c.requetes,
      erreurs5xx: c.erreurs5xx,
      erreurs404: c.erreurs404,
      tauxHit: c.requetes > 0 ? c.hits / c.requetes : null,
      robots: c.robots,
    }));
}

export async function collecterAnalytiqueHoraire(
  deps: DepsAnalytiqueHoraire = {},
): Promise<CollecteHoraire> {
  const env = deps.env ?? process.env;
  if (env["EXPLORATION_HORAIRE_ENABLED"] !== "true") {
    return { statut: "inactif", raison: "Lecture horaire éteinte." };
  }
  const jeton = env["CLOUDFLARE_ANALYTICS_TOKEN"];
  const zone = env["CLOUDFLARE_ZONE_ID"];
  if (!jeton || !zone) {
    return { statut: "inactif", raison: "Jeton de lecture ou zone Cloudflare non configurés." };
  }
  if (env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { statut: "indisponible", raison: "Mesure non disponible pendant la construction." };
  }
  const heures = Math.min(HEURES_MAX, Math.max(1, Math.trunc(deps.heures ?? 1) || 1));
  const maintenant = (deps.maintenant ?? (() => new Date()))().getTime();
  const finFenetre = Math.floor(maintenant / HEURE_MS) * HEURE_MS;
  const lignes: LigneHoraire[] = [];
  const heuresLues: string[] = [];
  const heuresEnEchec: string[] = [];
  const heuresIncompletes: string[] = [];
  let raison = PANNE;
  let arret = false;
  for (let i = heures; i >= 1; i -= 1) {
    const debut = enHeure(finFenetre - i * HEURE_MS);
    const fin = enHeure(finFenetre - (i - 1) * HEURE_MS);
    if (arret) {
      heuresEnEchec.push(debut);
      continue;
    }
    let r: LectureHeure;
    try {
      r = await lireHeure({ zone, debut, fin }, jeton, deps.fetchFn ?? fetch);
    } catch {
      r = { ok: false, raison: PANNE };
    }
    if (!r.ok) {
      raison = r.raison;
      arret = r.fatal === true;
      heuresEnEchec.push(debut);
      continue;
    }
    const { codes, cache, robots } = r.zone;
    if ([codes, cache, robots].some((l) => l.length >= LIMITE_LIGNES)) {
      heuresIncompletes.push(debut);
      continue;
    }
    heuresLues.push(debut);
    lignes.push(...agreger(debut, r.zone));
  }
  if (heuresLues.length === 0 && heuresIncompletes.length === 0) {
    return { statut: "indisponible", raison };
  }
  return {
    statut: "ok",
    lignes,
    incomplets: heuresIncompletes.length,
    heuresIncompletes,
    heuresLues,
    heuresEnEchec,
  };
}
