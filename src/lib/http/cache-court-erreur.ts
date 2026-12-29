/**
 * Une erreur 5xx ne doit jamais partir avec le cache court de `/fr/appel`.
 *
 * Le proxy pose `Cache-Control` AVANT le rendu et ne connaît pas le statut final ; quand la page
 * plante, Next 16 rend sa page d'erreur en 500 et GARDE cet en-tête (mesuré sur `next start`).
 * On le remplace donc au moment où les en-têtes partent (`writeHead`). Node seulement.
 */
import { ServerResponse } from "node:http";
import { CACHE_COURT_APPEL } from "./cache-court-appel";

export const CACHE_APRES_ERREUR = "private, no-store";

export function proteger5xxDuCacheCourt(
  env: Readonly<Record<string, string | undefined>> = process.env,
): void {
  if (env["APPEL_CACHE_COURT"] !== "true") return;
  const proto = ServerResponse.prototype;
  const origine = proto.writeHead;
  proto.writeHead = function (this: ServerResponse, ...args: unknown[]) {
    const statut = typeof args[0] === "number" ? args[0] : this.statusCode;
    if (statut >= 500 && this.getHeader("cache-control") === CACHE_COURT_APPEL) {
      this.setHeader("cache-control", CACHE_APRES_ERREUR);
    }
    return (origine as (...a: unknown[]) => ServerResponse).apply(this, args);
  } as typeof proto.writeHead;
}
