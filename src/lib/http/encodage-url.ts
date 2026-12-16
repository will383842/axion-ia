/**
 * Adresse mal encodée (ex. `%E9` hérité de Latin-1, `%C3%28`, `%2` tronqué) :
 * `decodeURIComponent` lève une `URIError` et la chaîne de routage répondait 500
 * (ou 520 derrière le CDN). Module PUR, edge-safe : aucun import Node.
 */

/** Vrai si le chemin (tel que reçu, encore encodé) ne peut pas être décodé en UTF-8. */
export function cheminMalEncode(pathname: string): boolean {
  try {
    decodeURIComponent(pathname);
    return false;
  } catch {
    return true;
  }
}

/** Réponse 400 sobre : jamais indexable, jamais mise en cache. */
export function reponseEncodageInvalide(): Response {
  return new Response("Bad Request", {
    status: 400,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
