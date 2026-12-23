/**
 * Googlebot et Bingbot vérifiés par les plages officielles, d'après Cloudflare (P-obs-1). Remplace
 * le journal Caddy, qui n'est pas sur le chemin du site.
 *
 * Lecture SEULE (GraphQL Analytics, droit `Analytics:Read`) de la veille (UTC), une requête par
 * moteur. `clientIP` est l'adresse réelle du visiteur vue par Cloudflare (celle que l'origine
 * reçoit dans `CF-Connecting-IP`).
 *
 * Pourquoi l'adresse et pas le seul réseau (`clientAsn`) : le réseau de Bing est aussi celui des
 * machines louées chez Microsoft Azure. Un imitateur hébergé là passerait pour Bingbot, et ses refus
 * (voulus) déclencheraient l'alerte « moteur refusé ». Google et Bing publient des plages, pas un réseau.
 *
 * DONNÉE PERSONNELLE : l'adresse, le chemin et la requête sont lus en mémoire, classés puis jetés ;
 * seuls des compteurs par robot sortent. Aucun écho du corps d'une réponse dans les motifs.
 */
import { URL_GRAPHQL_CLOUDFLARE } from "../geo/robots-cloudflare";
import { estAdresseLisible, estAdresseOfficielle, lirePlagesOfficielles } from "./plages-robots";
import { classerRobotExploration, type RobotMoteur } from "./robots";

const DELAI_MS = 20_000;
const LIMITE_LIGNES = 10_000;

export type TypeUrl = "page" | "rsc" | "fichiers-ia" | "plan" | "autre";

/** Classe une adresse reçue (chemin + requête) ; la valeur brute n'est jamais conservée. */
export function typeDeUrl(uri: string): TypeUrl {
  let chemin: string;
  let requete: string;
  try {
    const u = new URL(uri, "https://x.invalid");
    chemin = u.pathname;
    requete = u.search;
  } catch {
    return "autre";
  }
  if (/[?&]_rsc=/.test(requete)) return "rsc";
  // Fichiers écrits pour les IA (P-ia-11) : comptés à part du plan technique.
  if (
    chemin.startsWith("/api/markdown/") ||
    chemin === "/llms.txt" ||
    chemin === "/llms-full.txt"
  ) {
    return "fichiers-ia";
  }
  if (
    chemin === "/robots.txt" ||
    /^\/sitemap[^/]*\.xml$/.test(chemin) ||
    chemin.startsWith("/sitemaps/")
  ) {
    return "plan";
  }
  if (
    chemin.startsWith("/_next/") ||
    chemin.startsWith("/api/") ||
    /\.[a-z0-9]{2,5}$/i.test(chemin)
  ) {
    return "autre";
  }
  return "page";
}

export interface RobotSonde {
  readonly robot: string;
  /** Vrai : adresse dans les plages officielles du moteur. */
  readonly verifie: boolean;
  readonly total: number;
  readonly parType: Readonly<Record<TypeUrl, number>>;
  /** 403 et 429 : le site a refusé un robot. */
  readonly refus: number;
  readonly erreurs5xx: number;
  readonly dureeP75Ms: number | null;
}

export type VerificationRobots =
  | {
      readonly statut: "ok";
      readonly jour: string;
      readonly robots: readonly RobotSonde[];
      /** Requêtes dont l'adresse n'est dans aucune plage officielle : jamais attribuées. */
      readonly ecartes: number;
      /** Moteurs dont la réponse était tronquée : leurs compteurs sont des minimums. */
      readonly incomplets: number;
    }
  | { readonly statut: "indisponible"; readonly raison: string };

export interface DepsVerification {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchFn?: typeof fetch;
  readonly maintenant?: () => Date;
}

const FILTRES: ReadonlyArray<readonly [RobotMoteur, string]> = [
  ["bingbot", "bingbot"],
  ["googlebot", "Googlebot"],
];

const requete = (jeton: string): string =>
  `query($zone:string,$jour:Date){viewer{zones(filter:{zoneTag:$zone}){httpRequestsAdaptiveGroups(limit:${LIMITE_LIGNES},filter:{date:$jour,userAgent_like:"%${jeton}%"},orderBy:[count_DESC]){count dimensions{clientIP userAgent clientRequestPath clientRequestQuery edgeResponseStatus}}}}}`;

interface Groupe {
  count?: unknown;
  dimensions?: Record<string, unknown>;
}

const indisponible = (raison: string): VerificationRobots => ({ statut: "indisponible", raison });

export async function verifierRobotsCloudflare(
  deps: DepsVerification = {},
): Promise<VerificationRobots> {
  const env = deps.env ?? process.env;
  const jeton = env["CLOUDFLARE_API_TOKEN"];
  const zone = env["CLOUDFLARE_ZONE_ID"];
  if (!jeton || !zone) return indisponible("Jeton ou zone Cloudflare non configurés.");
  if (env["DATABASE_URL"]?.includes("stub.invalid")) {
    return indisponible("Mesure non disponible pendant la construction du site.");
  }
  const f = deps.fetchFn ?? fetch;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const jour = new Date(maintenant.getTime() - 86_400_000).toISOString().slice(0, 10);
  const plages = await lirePlagesOfficielles(f, maintenant);
  if (!plages) return indisponible("Listes officielles des adresses des robots illisibles.");

  const robots: RobotSonde[] = [];
  let ecartes = 0;
  let incomplets = 0;
  try {
    for (const [robot, filtre] of FILTRES) {
      const res = await f(URL_GRAPHQL_CLOUDFLARE, {
        method: "POST",
        headers: { authorization: `Bearer ${jeton}`, "content-type": "application/json" },
        body: JSON.stringify({ query: requete(filtre), variables: { zone, jour } }),
        signal: AbortSignal.timeout(DELAI_MS),
        cache: "no-store",
      });
      if (!res.ok) return indisponible("Cloudflare a refusé ou n'a pas répondu.");
      const json = (await res.json()) as {
        data?: { viewer?: { zones?: Array<{ httpRequestsAdaptiveGroups?: unknown }> } };
        errors?: unknown[];
      };
      const groupes = json.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups;
      if ((Array.isArray(json.errors) && json.errors.length > 0) || !Array.isArray(groupes)) {
        return indisponible("Cloudflare a refusé la requête de statistiques.");
      }
      if (groupes.length >= LIMITE_LIGNES) incomplets += 1;
      const parType: Record<TypeUrl, number> = {
        page: 0,
        rsc: 0,
        "fichiers-ia": 0,
        plan: 0,
        autre: 0,
      };
      let total = 0;
      let refus = 0;
      let erreurs5xx = 0;
      // Une même adresse revient sur des milliers de lignes : comparée une seule fois. En mémoire,
      // le temps de cette boucle.
      const officielles = new Map<string, boolean>();
      for (const g of groupes as Groupe[]) {
        const d = g.dimensions ?? {};
        const nombre = typeof g.count === "number" ? g.count : 0;
        const code = Number(d["edgeResponseStatus"]);
        if (nombre <= 0 || !Number.isInteger(code)) continue;
        if (classerRobotExploration(String(d["userAgent"] ?? "")) !== robot) continue;
        const ip = String(d["clientIP"] ?? "");
        let officielle = officielles.get(ip);
        if (officielle === undefined) {
          // Champ masqué ou retiré par Cloudflare : tout serait « écarté », donc un faux « 0 vérifié ».
          if (!estAdresseLisible(ip)) {
            return indisponible("Cloudflare ne donne pas d'adresse exploitable.");
          }
          officielle = estAdresseOfficielle(robot, ip, plages);
          officielles.set(ip, officielle);
        }
        if (!officielle) {
          ecartes += nombre;
          continue;
        }
        total += nombre;
        const qs = String(d["clientRequestQuery"] ?? "").replace(/^\?/, "");
        const chemin = String(d["clientRequestPath"] ?? "");
        parType[typeDeUrl(qs ? `${chemin}?${qs}` : chemin)] += nombre;
        if (code === 403 || code === 429) refus += nombre;
        if (code >= 500 && code < 600) erreurs5xx += nombre;
      }
      if (total > 0) {
        // Durée : Cloudflare ne rend que des moyennes par groupe, pas de p75 honnête.
        robots.push({
          robot,
          verifie: true,
          total,
          parType,
          refus,
          erreurs5xx,
          dureeP75Ms: null,
        });
      }
    }
  } catch {
    return indisponible("Cloudflare ne répond pas pour le moment.");
  }
  return { statut: "ok", jour, robots, ecartes, incomplets };
}
