/**
 * Cache court de `/fr/appel` chez Cloudflare (pic de visiteurs). ÉTEINT sans
 * `APPEL_CACHE_COURT="true"` (variable du SITE, lue à l'exécution). Module pur, importable en Edge.
 *
 * ⚠️ Next RETIRE `rsc`, `next-router-*` et `_rsc` de la requête avant d'appeler le proxy : les
 * contrôles sur ces en-têtes restent (autre appelant, `skipProxyUrlNormalize`), mais ce qui écarte
 * les requêtes RSC et les préchargements du routeur EN PRODUCTION est `demandeUnePage`
 * (`Accept` avec `text/html`, `Sec-Fetch-Dest` absent ou `document`).
 *
 * Limite assumée : la copie partagée ne porte pas l'article d'origine, et le `Referer` ne fait pas
 * partie de la clé de cache. En plein pic, la copie est presque toujours présente : « dernier article
 * lu » est alors presque toujours vide. Les adresses avec `depuis` ou `utm_*` ne sont pas concernées.
 */
import { SITE_URL } from "@/lib/site-url";
import {
  hotesDuSite,
  pageOrigineDepuisReferer,
  suiviOrigineActif,
} from "@/server/calendly/page-origine";

export const CACHE_COURT_APPEL = "public, max-age=0, s-maxage=60";

/**
 * Créneaux illisibles (Calendly en panne ou trop lent) : la page sort quand même, sans calendrier.
 * Elle ne doit pas être servie à tous pendant 60 s. On retient l'heure du dernier échec, et le garde
 * de sortie refuse la copie pendant `DUREE_SANS_COPIE_MS` : une durée, et non un simple oui/non, car
 * une visite réussie en parallèle effacerait l'échec avant que la page sans créneaux ne parte.
 * Rangé dans `globalThis` : la page et `instrumentation.ts` n'ont pas la même copie de ce module.
 */
export const DUREE_SANS_COPIE_MS = 15_000;
const CLE_ECHEC = Symbol.for("axion.appel.creneaux-illisibles");
type Memoire = { [CLE_ECHEC]?: number };

export function signalerCreneauxIllisibles(maintenant: number = Date.now()): void {
  (globalThis as Memoire)[CLE_ECHEC] = maintenant;
}

export function creneauxRecemmentIllisibles(maintenant: number = Date.now()): boolean {
  const dernier = (globalThis as Memoire)[CLE_ECHEC];
  return dernier !== undefined && maintenant - dernier < DUREE_SANS_COPIE_MS;
}

const CHEMIN = "/fr/appel";

const ENTETES_DU_ROUTEUR = [
  "rsc",
  "next-router-prefetch",
  "next-router-state-tree",
  "next-router-segment-prefetch",
] as const;

/** Session Auth.js (y compris en morceaux `.0`, `.1`) ou aperçu Next : page propre au visiteur. */
const COOKIE_PERSONNEL = /session-token|^__prerender_bypass$|^__next_preview_data$/i;

export interface RequeteCacheCourt {
  method: string;
  nextUrl: { pathname: string; search: string };
  headers: Pick<Headers, "get" | "has">;
  cookies: { getAll(): ReadonlyArray<{ name: string }> };
}

function demandeUnePage(entetes: RequeteCacheCourt["headers"]): boolean {
  const destination = entetes.get("sec-fetch-dest");
  if (destination !== null && destination !== "document") return false;
  return (entetes.get("accept") ?? "").includes("text/html");
}

export function peutRecevoirLeCacheCourtAppel(
  req: RequeteCacheCourt,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  if (env["APPEL_CACHE_COURT"] !== "true") return false;
  if (req.method !== "GET") return false;
  if (req.nextUrl.pathname !== CHEMIN) return false;
  if (req.nextUrl.search !== "") return false;
  if (ENTETES_DU_ROUTEUR.some((nom) => req.headers.has(nom))) return false;
  if (!demandeUnePage(req.headers)) return false;
  if (req.cookies.getAll().some((c) => COOKIE_PERSONNEL.test(c.name))) return false;
  // Suivi d'origine allumé : la page recopie l'article d'où vient le visiteur dans ses liens.
  if (
    suiviOrigineActif(env) &&
    pageOrigineDepuisReferer(req.headers.get("referer"), hotesDuSite(SITE_URL)) !== null
  ) {
    return false;
  }
  return true;
}
