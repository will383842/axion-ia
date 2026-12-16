/**
 * Exploration par robot et par code HTTP, via l'API GraphQL Analytics de Cloudflare (lot 16).
 *
 * - Lecture SEULE : une requête `query`, vers l'URL GraphQL de `geo/robots-cloudflare.ts` (importée,
 *   non modifiée). Droit requis : `Analytics:Read`, rien d'autre. Ni chemin, ni IP demandés :
 *   uniquement `date`, `userAgent`, `edgeResponseStatus`.
 * - Jeton ou zone absents, stub de build, refus, panne : `{ statut: "indisponible" }`, jamais
 *   d'exception, jamais d'écho du corps de la réponse.
 * - Les chiffres sont « déclarés » (user-agent) : la vérification est celle de `caddy.ts`.
 */
import { JOURS_RELUS, URL_GRAPHQL_CLOUDFLARE, fenetreJours } from "../geo/robots-cloudflare";
import { ROBOTS_IA } from "../geo/robots-ia";
import { classerRobotExploration, type LigneExploration } from "./robots";
import { jetonAnalytiqueCloudflare, RAISON_JETON_LECTURE_ABSENT } from "./jeton-cloudflare";

const DELAI_MS = 20_000;
const LIMITE_LIGNES = 10_000;

type Env = Readonly<Record<string, string | undefined>>;

const JETONS = ["Googlebot", "bingbot", ...ROBOTS_IA.map((r) => r.jeton)];
const FILTRE = JETONS.map((j) => `{userAgent_like:"%${j}%"}`).join(",");

export const REQUETE_EXPLORATION = `query($zone:string,$jour:Date){viewer{zones(filter:{zoneTag:$zone}){httpRequestsAdaptiveGroups(limit:${LIMITE_LIGNES},filter:{date:$jour,OR:[${FILTRE}]},orderBy:[count_DESC]){count dimensions{date userAgent edgeResponseStatus}}}}}`;

export type CollecteExploration =
  | {
      readonly statut: "ok";
      readonly jours: readonly string[];
      readonly lignes: readonly LigneExploration[];
      readonly incomplets: number;
    }
  | { readonly statut: "indisponible"; readonly raison: string };

export interface DepsExplorationCloudflare {
  readonly env?: Env;
  readonly fetchFn?: typeof fetch;
  readonly maintenant?: () => Date;
}

type Lecture =
  | { readonly ok: true; readonly lignes: readonly LigneExploration[]; readonly incomplet: boolean }
  | { readonly ok: false; readonly raison: string };

async function lireJour(
  jour: string,
  jeton: string,
  zone: string,
  fetchFn: typeof fetch,
): Promise<Lecture> {
  const res = await fetchFn(URL_GRAPHQL_CLOUDFLARE, {
    method: "POST",
    headers: { authorization: `Bearer ${jeton}`, "content-type": "application/json" },
    body: JSON.stringify({ query: REQUETE_EXPLORATION, variables: { zone, jour } }),
    signal: AbortSignal.timeout(DELAI_MS),
    cache: "no-store",
  });
  if (!res.ok) {
    return {
      ok: false,
      raison:
        res.status === 401 || res.status === 403
          ? "Le jeton Cloudflare n'a pas le droit de lire les statistiques (Analytics:Read)."
          : "Cloudflare ne répond pas pour le moment.",
    };
  }
  const json = (await res.json()) as {
    data?: { viewer?: { zones?: Array<{ httpRequestsAdaptiveGroups?: unknown }> } };
    errors?: unknown[];
  };
  if (Array.isArray(json.errors) && json.errors.length > 0) {
    return { ok: false, raison: "Cloudflare a refusé la requête de statistiques." };
  }
  const groupes = json.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups;
  if (!Array.isArray(groupes)) return { ok: false, raison: "Réponse de Cloudflare inattendue." };
  const cumul = new Map<string, LigneExploration>();
  for (const g of groupes as Array<{ count?: unknown; dimensions?: Record<string, unknown> }>) {
    const robot = classerRobotExploration(String(g?.dimensions?.["userAgent"] ?? ""));
    const code = Number(g?.dimensions?.["edgeResponseStatus"]);
    const nombre = typeof g?.count === "number" ? g.count : 0;
    if (!robot || !Number.isInteger(code) || nombre <= 0) continue;
    const cle = `${robot}|${code}`;
    const avant = cumul.get(cle);
    cumul.set(cle, { date: jour, robot, code, nombre: (avant?.nombre ?? 0) + nombre });
  }
  return { ok: true, incomplet: groupes.length >= LIMITE_LIGNES, lignes: [...cumul.values()] };
}

export async function collecterExplorationCloudflare(
  deps: DepsExplorationCloudflare = {},
): Promise<CollecteExploration> {
  const env = deps.env ?? process.env;
  const jeton = jetonAnalytiqueCloudflare(env);
  const zone = env["CLOUDFLARE_ZONE_ID"];
  if (!jeton) {
    return { statut: "indisponible", raison: RAISON_JETON_LECTURE_ABSENT };
  }
  if (!zone) {
    return { statut: "indisponible", raison: "Jeton ou zone Cloudflare non configurés." };
  }
  if (env["DATABASE_URL"]?.includes("stub.invalid")) {
    return {
      statut: "indisponible",
      raison: "Mesure non disponible pendant la construction du site.",
    };
  }
  const fenetre = fenetreJours((deps.maintenant ?? (() => new Date()))());
  if (fenetre.length !== JOURS_RELUS) {
    return { statut: "indisponible", raison: "Fenêtre de lecture invalide." };
  }
  const jours: string[] = [];
  const lignes: LigneExploration[] = [];
  let incomplets = 0;
  try {
    for (const jour of fenetre) {
      const r = await lireJour(jour, jeton, zone, deps.fetchFn ?? fetch);
      if (!r.ok) return { statut: "indisponible", raison: r.raison };
      if (r.incomplet) {
        incomplets += 1;
        continue;
      }
      if (r.lignes.length === 0) continue;
      jours.push(jour);
      lignes.push(...r.lignes);
    }
  } catch {
    return { statut: "indisponible", raison: "Cloudflare ne répond pas pour le moment." };
  }
  return { statut: "ok", jours, lignes, incomplets };
}
