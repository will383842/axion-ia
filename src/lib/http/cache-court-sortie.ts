/**
 * Dernier contrôle avant l'envoi : le cache court de `/fr/appel` ne sort que sur une page, c'est-à-dire
 * une réponse 200 en `text/html`, et jamais juste après un échec de lecture des créneaux.
 *
 * Le proxy pose `Cache-Control` AVANT le rendu : il ignore le statut et le type finaux, et Next lui
 * cache `rsc`. Mesuré sur `next start`, l'en-tête restait sinon sur la page d'erreur 500 et, pour une
 * requête `rsc: 1` forgée avec `Accept: text/html`, sur la 307 et le contenu RSC. On le remplace donc
 * au moment où les en-têtes partent (`writeHead`). Node seulement.
 */
import { ServerResponse } from "node:http";
import { CACHE_COURT_APPEL, creneauxRecemmentIllisibles } from "./cache-court-appel";

export const CACHE_REFUSE = "private, no-store";

export function reserverLeCacheCourtAuxPages(
  env: Readonly<Record<string, string | undefined>> = process.env,
): void {
  if (env["APPEL_CACHE_COURT"] !== "true") return;
  const proto = ServerResponse.prototype;
  const origine = proto.writeHead;
  proto.writeHead = function (this: ServerResponse, ...args: unknown[]) {
    if (this.getHeader("cache-control") === CACHE_COURT_APPEL) {
      const statut = typeof args[0] === "number" ? args[0] : this.statusCode;
      const type = String(this.getHeader("content-type") ?? "");
      if (statut !== 200 || !type.startsWith("text/html") || creneauxRecemmentIllisibles()) {
        this.setHeader("cache-control", CACHE_REFUSE);
      }
    }
    return (origine as (...a: unknown[]) => ServerResponse).apply(this, args);
  } as typeof proto.writeHead;
}
