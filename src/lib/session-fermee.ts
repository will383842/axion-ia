import { b64urlDecode } from "./b64url";

/**
 * Clé d'une session fermée. Calculée sur les OCTETS DÉCODÉS du contenu signé, jamais sur le texte du cookie :
 * un même jeton s'écrit de plusieurs façons valides (derniers bits, espaces).
 */
export async function cleSessionFermee(jeton: string): Promise<string> {
  const contenu = jeton.split(".")[0] ?? "";
  let octets: Uint8Array;
  try {
    octets = b64urlDecode(contenu);
  } catch {
    octets = new TextEncoder().encode(contenu);
  }
  const prefixe = new TextEncoder().encode("session-fermee:");
  const tout = new Uint8Array(prefixe.length + octets.length);
  tout.set(prefixe);
  tout.set(octets, prefixe.length);
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", tout as BufferSource));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}
