/**
 * Lecture Cloudflare par dossier (lot 26) : GraphQL Analytics, requête `query` seule, droit
 * `Analytics:Read`. Chaque ligne est agrégée TOUT DE SUITE au premier segment du chemin ; ni
 * l'adresse IP, ni le chemin complet, ni la requête, ni le user-agent ne sortent de ce module.
 *
 * - Seul un Googlebot VÉRIFIÉ par DNS inverse est compté (`verifierRobotParDnsInverse`). Un
 *   faux Googlebot, ou une adresse non vérifiée faute de budget, va dans `ecartes`.
 * - Les robots d'IA ne sont PAS comptés : ils ne publient pas de domaine à vérifier, un
 *   user-agent seul est déclaratif (voir `caddy.ts`). Leurs passages restent dans l'instantané du lot 16, « déclarés ».
 * - Temps d'origine : `avg{originResponseDurationMs}` ; si le schéma le refuse, la requête est
 *   rejouée sans lui et le temps vaut `null` (jamais un faux zéro).
 * - Jeton ou zone absents, stub de build, refus, panne (DNS compris) : « indisponible », jamais d'exception.
 */
import { URL_GRAPHQL_CLOUDFLARE } from "../geo/robots-cloudflare";
import { DNS_SYSTEME, verifierRobotParDnsInverse, type Dns } from "./caddy";
import { dossierDe, typeFichier, type LigneDossier } from "./dossiers";
import { categorieGaspillage } from "./gaspillage";
import { classerRobotExploration } from "./robots";

export const JOURS_DOSSIERS = 7;
const DELAI_MS = 20_000;
const LIMITE_LIGNES = 10_000;
const MAX_ADRESSES_DOSSIERS = 300;
const PARALLELE = 10;
const MAX_CHEMINS = 20_000;

type Env = Readonly<Record<string, string | undefined>>;

const DIMENSIONS =
  "clientIP userAgent clientRequestPath clientRequestQuery edgeResponseStatus edgeResponseContentTypeName";

function requete(avecMs: boolean): string {
  const ms = avecMs ? " avg{originResponseDurationMs}" : "";
  return `query($zone:string,$jour:Date){viewer{zones(filter:{zoneTag:$zone}){httpRequestsAdaptiveGroups(limit:${LIMITE_LIGNES},filter:{date:$jour,userAgent_like:"%Googlebot%"},orderBy:[count_DESC]){count${ms} dimensions{${DIMENSIONS}}}}}}`;
}
export const REQUETE_DOSSIERS = requete(true);

export type CollecteDossiers =
  | {
      readonly statut: "ok";
      readonly jours: readonly string[];
      readonly lignes: readonly LigneDossier[];
      /** Passages de faux Googlebot ou d'adresses non vérifiées : comptés à part. */
      readonly ecartes: number;
      readonly incomplets: number;
      /** Chemins vus (public seulement) avec leur jour : sert au suivi « jamais vu » / « sans passage ». */
      readonly vus: ReadonlyArray<{ readonly chemin: string; readonly jour: string }>;
    }
  | { readonly statut: "indisponible"; readonly raison: string };

export interface DepsDossiersCloudflare {
  readonly env?: Env;
  readonly fetchFn?: typeof fetch;
  readonly maintenant?: () => Date;
  readonly dns?: Dns;
  readonly adminSegment?: string;
}

interface Brut {
  readonly ip: string;
  readonly chemin: string;
  readonly parametres: boolean;
  readonly code: number;
  readonly type: string;
  readonly nombre: number;
  readonly ms: number | null;
}

type Lecture =
  | { readonly ok: true; readonly brutes: readonly Brut[]; readonly incomplet: boolean }
  | { readonly ok: false; readonly raison: string };

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

export function fenetreDossiers(maintenant: Date): string[] {
  const t = Date.parse(`${enJour(maintenant)}T00:00:00Z`);
  return Array.from({ length: JOURS_DOSSIERS }, (_, i) =>
    enJour(new Date(t - (JOURS_DOSSIERS - i) * 86_400_000)),
  );
}

async function appeler(
  jour: string,
  jeton: string,
  zone: string,
  f: typeof fetch,
  avecMs: boolean,
) {
  return f(URL_GRAPHQL_CLOUDFLARE, {
    method: "POST",
    headers: { authorization: `Bearer ${jeton}`, "content-type": "application/json" },
    body: JSON.stringify({ query: requete(avecMs), variables: { zone, jour } }),
    signal: AbortSignal.timeout(DELAI_MS),
    cache: "no-store",
  });
}

type Reponse = {
  data?: { viewer?: { zones?: Array<{ httpRequestsAdaptiveGroups?: unknown }> } };
  errors?: unknown[];
};

async function lireJour(
  jour: string,
  jeton: string,
  zone: string,
  f: typeof fetch,
): Promise<Lecture> {
  let avecMs = true;
  for (let essai = 0; essai < 2; essai += 1) {
    const res = await appeler(jour, jeton, zone, f, avecMs);
    if (!res.ok) {
      return {
        ok: false,
        raison:
          res.status === 401 || res.status === 403
            ? "Le jeton Cloudflare n'a pas le droit de lire les statistiques (Analytics:Read)."
            : "Cloudflare ne répond pas pour le moment.",
      };
    }
    const json = (await res.json()) as Reponse;
    if (Array.isArray(json.errors) && json.errors.length > 0) {
      if (avecMs) {
        avecMs = false; // champ de temps d'origine refusé par le schéma : on rejoue sans
        continue;
      }
      return { ok: false, raison: "Cloudflare a refusé la requête de statistiques." };
    }
    const groupes = json.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups;
    if (!Array.isArray(groupes)) return { ok: false, raison: "Réponse de Cloudflare inattendue." };
    const brutes: Brut[] = [];
    for (const g of groupes as Array<{
      count?: unknown;
      avg?: { originResponseDurationMs?: unknown };
      dimensions?: Record<string, unknown>;
    }>) {
      const d = g?.dimensions ?? {};
      if (classerRobotExploration(String(d["userAgent"] ?? "")) !== "googlebot") continue;
      const code = Number(d["edgeResponseStatus"]);
      const nombre = typeof g?.count === "number" ? g.count : 0;
      if (!Number.isInteger(code) || nombre <= 0) continue;
      const msBrut = g?.avg?.originResponseDurationMs;
      brutes.push({
        ip: typeof d["clientIP"] === "string" ? (d["clientIP"] as string) : "",
        chemin: String(d["clientRequestPath"] ?? ""),
        parametres: String(d["clientRequestQuery"] ?? "") !== "",
        code,
        type: typeFichier(String(d["edgeResponseContentTypeName"] ?? "")),
        nombre,
        ms: avecMs && typeof msBrut === "number" && Number.isFinite(msBrut) ? msBrut : null,
      });
    }
    return { ok: true, brutes, incomplet: groupes.length >= LIMITE_LIGNES };
  }
  return { ok: false, raison: "Cloudflare a refusé la requête de statistiques." };
}

export async function collecterDossiersCloudflare(
  deps: DepsDossiersCloudflare = {},
): Promise<CollecteDossiers> {
  const env = deps.env ?? process.env;
  const jeton = env["CLOUDFLARE_API_TOKEN"];
  const zone = env["CLOUDFLARE_ZONE_ID"];
  if (!jeton || !zone) {
    return { statut: "indisponible", raison: "Jeton ou zone Cloudflare non configurés." };
  }
  if (env["DATABASE_URL"]?.includes("stub.invalid")) {
    return {
      statut: "indisponible",
      raison: "Mesure non disponible pendant la construction du site.",
    };
  }
  const admin = deps.adminSegment ?? env["ADMIN_URL_PREFIX"] ?? "";
  const dnsBase = deps.dns ?? DNS_SYSTEME;
  // « Nom inconnu » est une réponse ; un délai ou un refus est une panne (tout serait écarté à tort).
  let dnsRepond = false;
  const dnsImpl: Dns = {
    resolve: dnsBase.resolve,
    reverse: async (ip) => {
      try {
        const noms = await dnsBase.reverse(ip);
        dnsRepond = true;
        return noms;
      } catch (e) {
        const code = (e as { code?: unknown } | null)?.code;
        if (code === "ENOTFOUND" || code === "ENODATA") dnsRepond = true;
        throw e;
      }
    },
  };
  const f = deps.fetchFn ?? fetch;
  const cache = new Map<string, boolean>();
  const jours: string[] = [];
  const lignes: LigneDossier[] = [];
  const vus: Array<{ chemin: string; jour: string }> = [];
  const vusCles = new Set<string>();
  let ecartes = 0;
  let incomplets = 0;
  try {
    for (const jour of fenetreDossiers((deps.maintenant ?? (() => new Date()))())) {
      const r = await lireJour(jour, jeton, zone, f);
      if (!r.ok) return { statut: "indisponible", raison: r.raison };
      if (r.incomplet) {
        incomplets += 1;
        continue;
      }
      if (r.brutes.length === 0) continue;
      // Vérification DNS inverse, par lots, bornée en nombre d'adresses distinctes.
      const aVerifier = [...new Set(r.brutes.map((b) => b.ip))].filter((ip) => !cache.has(ip));
      for (let i = 0; i < aVerifier.length; i += PARALLELE) {
        await Promise.all(
          aVerifier.slice(i, i + PARALLELE).map(async (ip) => {
            if (ip === "" || cache.size >= MAX_ADRESSES_DOSSIERS) {
              cache.set(ip, false);
              return;
            }
            cache.set(ip, await verifierRobotParDnsInverse("googlebot", ip, dnsImpl));
          }),
        );
      }
      jours.push(jour);
      for (const b of r.brutes) {
        if (cache.get(b.ip) !== true) {
          ecartes += b.nombre;
          continue;
        }
        const gaspille = categorieGaspillage(b.chemin, b.code, b.parametres, admin);
        lignes.push({
          dossier: dossierDe(b.chemin, admin),
          code: b.code,
          nombre: b.nombre,
          type: b.type,
          ms: b.ms,
          gaspille,
        });
        if (gaspille === null || gaspille === "anciennes_adresses") {
          const chemin = (b.chemin.split(/[?#]/)[0] ?? "").replace(/\/+$/, "") || "/";
          const cle = `${jour}|${chemin}`;
          if (!vusCles.has(cle) && vus.length < MAX_CHEMINS && b.code >= 200 && b.code < 300) {
            vusCles.add(cle);
            vus.push({ chemin, jour });
          }
        }
      }
    }
  } catch {
    return { statut: "indisponible", raison: "Cloudflare ne répond pas pour le moment." };
  }
  if (jours.length > 0 && !dnsRepond) {
    return { statut: "indisponible", raison: "La vérification DNS des robots ne répond pas." };
  }
  return { statut: "ok", jours, lignes, ecartes, incomplets, vus };
}
