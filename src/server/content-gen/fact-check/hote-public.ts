/**
 * Garde anti-SSRF : quels hôtes et quelles adresses peuvent être lus. Module pur (aucune entrée-sortie,
 * la résolution DNS et la requête sont injectées).
 */

export function hote(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Seuls des hôtes publics sont testés (jamais localhost, adresse IP ou nom interne : SSRF). */
export function hotePublic(url: string): boolean {
  const h = hote(url).replace(/\.$/, "");
  if (!h || !h.includes(".")) return false;
  // Services de résolution d'IP (127.0.0.1.nip.io…) et noms contenant une adresse : refusés.
  if (
    /(^|\.)(nip\.io|sslip\.io|xip\.io|localtest\.me)$/i.test(h) ||
    /\d+[.-]\d+[.-]\d+[.-]\d+/.test(h)
  )
    return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(":") || h.startsWith("[")) return false;
  return !/(^|\.)(localhost|local|internal|intranet|lan)$/i.test(h);
}

export function urlHttpsPublique(url: string): boolean {
  try {
    return new URL(url).protocol === "https:" && hotePublic(url);
  } catch {
    return false;
  }
}

/** Adresse résolue non publique. Illisible = refusée. */
export function adressePrivee(adresse: string): boolean {
  const a = adresse.toLowerCase();
  // IPv6 : seule la plage globale 2000::/3 est admise (sauf 6to4, qui enveloppe une IPv4).
  if (a.includes(":")) return !/^[23][0-9a-f]{3}:/.test(a) || a.startsWith("2002:");
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a);
  if (!m) return true;
  const [x, y] = [Number(m[1]), Number(m[2])];
  return (
    x === 0 ||
    x === 10 ||
    x === 127 ||
    x >= 224 ||
    (x === 100 && y >= 64 && y <= 127) ||
    (x === 169 && y === 254) ||
    (x === 172 && y >= 16 && y <= 31) ||
    (x === 192 && (y === 168 || y === 0)) ||
    (x === 198 && (y === 18 || y === 19))
  );
}

export interface DepsRedirections {
  /** Requête SANS suivi automatique des redirections. */
  readonly requeter: (url: string) => Promise<Response>;
  readonly resoudre: (hote: string) => Promise<ReadonlyArray<string>>;
}

/**
 * Suit les redirections à la main ; à CHAQUE saut : https, hôte public et adresses résolues
 * publiques. Lève si un saut est refusé ou s'il y a trop de redirections.
 */
export async function suivreRedirectionsSures(
  depart: string,
  deps: DepsRedirections,
  maxSauts = 5,
): Promise<{ reponse: Response; urlFinale: string }> {
  let url = depart;
  for (let saut = 0; saut <= maxSauts; saut++) {
    if (!urlHttpsPublique(url)) throw new Error("adresse refusée");
    const adresses = await deps.resoudre(new URL(url).hostname);
    if (adresses.length === 0 || adresses.some(adressePrivee)) {
      throw new Error("adresse résolue non publique");
    }
    const reponse = await deps.requeter(url);
    const cible = reponse.headers.get("location");
    if (reponse.status < 300 || reponse.status >= 400 || !cible) {
      return { reponse, urlFinale: url };
    }
    await reponse.body?.cancel().catch(() => undefined);
    url = new URL(cible, url).toString();
  }
  throw new Error("trop de redirections");
}
