/**
 * H6 — lecture conditionnelle (ETag / Last-Modified → 304) pour les réponses machine du site
 * (version Markdown, flux RSS). Googlebot, Bingbot et Cloudflare (revalidation d'un objet périmé)
 * savent renvoyer `If-None-Match` / `If-Modified-Since` : si rien n'a changé, on répond 304 sans
 * corps au lieu de renvoyer des dizaines de Ko.
 *
 * Règles (RFC 9110 §13) :
 *  - GET et HEAD seulement ; toute autre méthode : réponse 200 normale ;
 *  - `If-None-Match` prime sur `If-Modified-Since` ; comparaison FAIBLE des étiquettes ;
 *  - l'ETag est une empreinte du CORPS réellement servi (jamais d'une date) : il change dès que
 *    le texte change, y compris quand une variable résolue à la volée (prix) change ;
 *  - `If-Modified-Since` n'est honoré que si l'appelant déclare sa date FIABLE (`dateFiable`).
 *    Par défaut elle ne l'est pas : une date éditoriale de repli ne prouve pas que le corps est
 *    inchangé, et un 304 à tort figerait une page périmée chez le moteur. (Brique pour V2-6 : les
 *    dates de modification réelles pourront passer `dateFiable: true`.)
 *
 * Module serveur Node (node:crypto) : ne PAS l'importer depuis `src/proxy.ts` (edge).
 */
import { createHash } from "node:crypto";

/** ETag faible `W/"…"` : empreinte SHA-256 tronquée (16 hex) du corps servi. */
export function etagFaible(corps: string): string {
  return `W/"${createHash("sha256").update(corps).digest("hex").slice(0, 16)}"`;
}

function sansFaiblesse(etag: string): string {
  return etag.trim().replace(/^W\//, "");
}

/** `If-None-Match` correspond-il à l'ETag courant ? (`*`, liste, comparaison faible). */
export function correspondEtag(ifNoneMatch: string | null, etag: string): boolean {
  if (ifNoneMatch === null) return false;
  const brut = ifNoneMatch.trim();
  if (brut === "*") return true;
  const cible = sansFaiblesse(etag);
  const etiquettes = brut.match(/(?:W\/)?"[^"]*"/g) ?? [];
  return etiquettes.some((e) => sansFaiblesse(e) === cible);
}

/** Vrai si la ressource a changé depuis la date reçue. Date illisible : vrai (réponse complète). */
export function modifieeDepuis(ifModifiedSince: string | null, modifieeLe: Date): boolean {
  if (ifModifiedSince === null) return true;
  const t = Date.parse(ifModifiedSince);
  if (!Number.isFinite(t)) return true;
  // Les dates HTTP n'ont pas de millisecondes.
  return Math.floor(modifieeLe.getTime() / 1000) * 1000 > t;
}

export interface OptionsConditionnelle {
  /** En-têtes de la réponse 200 (type, cache, Link…). Repris tels quels sur le 304. */
  readonly headers: Readonly<Record<string, string>>;
  /** Date de dernière modification connue ; publiée en `Last-Modified` si valide. */
  readonly modifieeLe?: Date;
  /** `modifieeLe` prouve-t-elle que le corps est inchangé ? Sinon `If-Modified-Since` est ignoré. */
  readonly dateFiable?: boolean;
}

/** Réponse 200 avec validateurs, ou 304 sans corps si la requête est conditionnelle et à jour. */
export function reponseConditionnelle(
  req: Pick<Request, "method" | "headers">,
  corps: string,
  options: OptionsConditionnelle,
): Response {
  const etag = etagFaible(corps);
  const headers = new Headers(options.headers);
  headers.set("ETag", etag);
  const date =
    options.modifieeLe && Number.isFinite(options.modifieeLe.getTime()) ? options.modifieeLe : null;
  if (date) headers.set("Last-Modified", date.toUTCString());

  const methodeLecture = req.method === "GET" || req.method === "HEAD";
  if (methodeLecture) {
    const inm = req.headers.get("if-none-match");
    const ims = req.headers.get("if-modified-since");
    const inchange =
      inm !== null
        ? correspondEtag(inm, etag)
        : options.dateFiable === true && date !== null && !modifieeDepuis(ims, date);
    if (inchange && (inm !== null || ims !== null)) {
      headers.delete("Content-Type");
      headers.delete("Content-Length");
      return new Response(null, { status: 304, headers });
    }
  }
  return new Response(corps, { status: 200, headers });
}
