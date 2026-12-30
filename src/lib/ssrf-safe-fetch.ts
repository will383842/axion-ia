/**
 * Requêtes sortantes vers des adresses fournies par des tiers (OWASP A10).
 *
 * Ce que fait `ssrfSafeFetch` :
 *  1. Protocole `http:` ou `https:` seulement.
 *  2. Résout le nom et regarde TOUTES ses adresses (IPv4 et IPv6) : refus si une
 *     seule est privée, locale ou réservée.
 *  3. Suit les redirections à la main et recontrôle chaque étape (5 par défaut).
 *  4. Le `signal` de l'appelant couvre aussi la résolution du nom.
 *
 * Limite : la connexion n'est pas forcée sur l'adresse contrôlée. `fetch` résout
 * le nom une seconde fois ; une réponse DNS qui change entre les deux n'est pas
 * couverte (il faudrait un `dispatcher` `undici`, absent des dépendances).
 *
 * Node seulement (module DNS), pas le runtime Edge.
 */

import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const DEFAULT_MAX_REDIRECTS = 5;

/** Blocs IPv4 privés / réservés (RFC 1918 + IANA + cloud metadata). */
const PRIVATE_IPV4_RANGES: ReadonlyArray<readonly [bigint, bigint]> = [
  // 0.0.0.0/8 — "this network"
  [ipv4ToInt("0.0.0.0"), ipv4ToInt("0.255.255.255")],
  // 10.0.0.0/8 — RFC 1918 private
  [ipv4ToInt("10.0.0.0"), ipv4ToInt("10.255.255.255")],
  // 100.64.0.0/10 — CGNAT (RFC 6598)
  [ipv4ToInt("100.64.0.0"), ipv4ToInt("100.127.255.255")],
  // 127.0.0.0/8 — loopback
  [ipv4ToInt("127.0.0.0"), ipv4ToInt("127.255.255.255")],
  // 169.254.0.0/16 — link-local + AWS/GCP/Azure metadata service (169.254.169.254)
  [ipv4ToInt("169.254.0.0"), ipv4ToInt("169.254.255.255")],
  // 172.16.0.0/12 — RFC 1918 private
  [ipv4ToInt("172.16.0.0"), ipv4ToInt("172.31.255.255")],
  // 192.0.0.0/24 — IETF protocol assignments
  [ipv4ToInt("192.0.0.0"), ipv4ToInt("192.0.0.255")],
  // 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 — documentation
  [ipv4ToInt("192.0.2.0"), ipv4ToInt("192.0.2.255")],
  [ipv4ToInt("198.51.100.0"), ipv4ToInt("198.51.100.255")],
  [ipv4ToInt("203.0.113.0"), ipv4ToInt("203.0.113.255")],
  // 192.168.0.0/16 — RFC 1918 private
  [ipv4ToInt("192.168.0.0"), ipv4ToInt("192.168.255.255")],
  // 198.18.0.0/15 — benchmarking
  [ipv4ToInt("198.18.0.0"), ipv4ToInt("198.19.255.255")],
  // 224.0.0.0/4 — multicast
  [ipv4ToInt("224.0.0.0"), ipv4ToInt("239.255.255.255")],
  // 240.0.0.0/4 — reserved
  [ipv4ToInt("240.0.0.0"), ipv4ToInt("255.255.255.255")],
];

function ipv4ToInt(ip: string): bigint {
  const parts = ip.split(".").map(Number);
  return (
    (BigInt(parts[0] ?? 0) << 24n) |
    (BigInt(parts[1] ?? 0) << 16n) |
    (BigInt(parts[2] ?? 0) << 8n) |
    BigInt(parts[3] ?? 0)
  );
}

function intToIpv4(n: bigint): string {
  return [24n, 16n, 8n, 0n].map((d) => String((n >> d) & 255n)).join(".");
}

function isPrivateIPv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  for (const [lo, hi] of PRIVATE_IPV4_RANGES) {
    if (n >= lo && n <= hi) return true;
  }
  return false;
}

function liste(...reseaux: ReadonlyArray<readonly [string, number]>): BlockList {
  const bloc = new BlockList();
  for (const [adresse, prefixe] of reseaux) bloc.addSubnet(adresse, prefixe, "ipv6");
  return bloc;
}

/** IPv6 : seule la plage globale est admise, moins ses blocs réservés. */
const IPV6_GLOBAL = liste(["2000::", 3]);
/** Protocoles IETF (dont Teredo), documentation, 6to4. */
const IPV6_RESERVE = liste(["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]);
/** IPv4 écrite en IPv6 (`::ffff:A.B.C.D`) : jugée sur sa partie IPv4. */
const IPV4_MAPPEE = liste(["::ffff:0:0", 96]);
const IPV4_PRIVEE = new BlockList();
for (const [lo, hi] of PRIVATE_IPV4_RANGES) {
  IPV4_PRIVEE.addRange(intToIpv4(lo), intToIpv4(hi), "ipv4");
}

/** Adresse non publique. Illisible = refusée. */
function estNonPublique(adresse: string): boolean {
  const famille = isIP(adresse);
  if (famille === 4) return isPrivateIPv4(adresse);
  if (famille !== 6 || adresse.includes("%")) return true;
  // `BlockList` compare les règles IPv4 à la partie IPv4 d'une adresse mappée.
  if (IPV4_MAPPEE.check(adresse, "ipv6")) return IPV4_PRIVEE.check(adresse, "ipv6");
  return !IPV6_GLOBAL.check(adresse, "ipv6") || IPV6_RESERVE.check(adresse, "ipv6");
}

async function assertPublicHost(hostname: string): Promise<void> {
  // Une IP littérale passe aussi par `lookup`, qui la rend telle quelle.
  let adresses: ReadonlyArray<string>;
  try {
    adresses = (await lookup(hostname, { all: true })).map((a) => a.address);
  } catch {
    adresses = [];
  }
  if (adresses.length === 0) {
    throw new Error(`ssrf-safe-fetch: DNS lookup failed for hostname "${hostname}"`);
  }
  const refusee = adresses.find(estNonPublique);
  if (refusee !== undefined) {
    throw new Error(
      `ssrf-safe-fetch: hostname "${hostname}" resolves to private/reserved IP "${refusee}" — refused.`,
    );
  }
}

/** Rend la main dès que le `signal` s'arrête, avec sa raison (la même que `fetch`). */
function sousSignal(travail: Promise<void>, signal: AbortSignal | null | undefined): Promise<void> {
  if (!signal) return travail;
  return new Promise((resolve, reject) => {
    const arreter = () => reject(signal.reason);
    signal.addEventListener("abort", arreter, { once: true });
    if (signal.aborted) arreter();
    travail.then(resolve, reject).finally(() => signal.removeEventListener("abort", arreter));
  });
}

/** En-tête reçu octet par octet : relu en UTF-8, comme le fait le `fetch` natif. */
function lireLocation(location: string): string {
  return /[^\x00-\x7f]/.test(location)
    ? Buffer.from(location, "latin1").toString("utf8")
    : location;
}

export interface SsrfSafeFetchOptions extends RequestInit {
  /** Cap profondeur redirects (default 5). */
  readonly maxRedirects?: number;
}

/**
 * `fetch()` avec garde-fou anti-SSRF.
 *
 * Comportement :
 *  - Protocole http/https obligatoire (throw sinon).
 *  - Nom résolu → throw si une de ses adresses est privée/réservée.
 *  - Redirects suivis manuellement → chaque target re-validée.
 *  - `Response` rendue identique au comportement `redirect: "follow"` normal.
 *
 * En cas de blocage SSRF, lève une `Error` (à attraper par le caller).
 */
export async function ssrfSafeFetch(
  input: string,
  options: SsrfSafeFetchOptions = {},
): Promise<Response> {
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  // Pré-validation pour ne pas leak les options vers fetch.
  const { maxRedirects: _drop, ...fetchOptions } = options;

  let currentUrl = input;
  let redirects = 0;

  while (true) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      throw new Error(`ssrf-safe-fetch: invalid URL "${currentUrl}"`);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`ssrf-safe-fetch: protocol "${parsed.protocol}" not allowed`);
    }
    await sousSignal(assertPublicHost(parsed.hostname), fetchOptions.signal);

    const response = await fetch(currentUrl, {
      ...fetchOptions,
      redirect: "manual",
    });

    // 3xx avec Location → on suit nous-mêmes après validation.
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return response;
      await response.body?.cancel().catch(() => undefined);
      if (redirects >= maxRedirects) {
        throw new Error(`ssrf-safe-fetch: max redirects (${maxRedirects}) exceeded`);
      }
      redirects += 1;
      // Resolve relative redirects vs current URL (RFC 7231).
      currentUrl = new URL(lireLocation(location), currentUrl).toString();
      continue;
    }
    return response;
  }
}
