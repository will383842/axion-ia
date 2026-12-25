/**
 * Connexion aux sous-domaines relevés (R17) : adresses publiques seulement, et connexion à
 * l'adresse VÉRIFIÉE (une seconde résolution pourrait en rendre une autre).
 */
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";

const INTERDITES = new BlockList();
for (const [reseau, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  INTERDITES.addSubnet(reseau, bits, "ipv4");
}
// Teredo et documentation, 6to4 : des adresses « globales » qui mènent ailleurs.
INTERDITES.addSubnet("2001::", 32, "ipv6");
INTERDITES.addSubnet("2001:db8::", 32, "ipv6");
INTERDITES.addSubnet("2002::", 16, "ipv6");

/** En IPv6, seule la plage globale est admise : local, lien local et formes mappées sont hors d'elle. */
const GLOBALES_V6 = new BlockList();
GLOBALES_V6.addSubnet("2000::", 3, "ipv6");

export function adressePublique(ip: string): boolean {
  const famille = isIP(ip);
  if (famille === 4) return !INTERDITES.check(ip, "ipv4");
  if (famille === 6) return GLOBALES_V6.check(ip, "ipv6") && !INTERDITES.check(ip, "ipv6");
  return false;
}

/** GET https sur l'adresse donnée (nom gardé pour l'en-tête et le certificat), sans redirection. */
export function lirePageEpinglee(
  nom: string,
  ip: string,
  chemin: string,
  delaiMs: number,
): Promise<Response> {
  const famille = isIP(ip);
  return new Promise((ok, ko) => {
    const req = request(
      {
        host: nom,
        servername: nom,
        path: chemin,
        agent: false,
        signal: AbortSignal.timeout(delaiMs),
        lookup: (_h, options, cb) => {
          if (options.all) cb(null, [{ address: ip, family: famille }]);
          else cb(null, ip, famille);
        },
      },
      (res) => {
        const entetes = new Headers();
        for (const [k, v] of Object.entries(res.headers)) {
          if (v !== undefined) entetes.set(k, Array.isArray(v) ? v.join(", ") : v);
        }
        const statut = res.statusCode ?? 0;
        const vide = statut === 204 || statut === 205 || statut === 304;
        if (vide) res.resume();
        try {
          const corps = vide ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>);
          ok(new Response(corps, { status: statut, headers: entetes }));
        } catch (e) {
          res.destroy();
          ko(e);
        }
      },
    );
    req.on("error", ko);
    req.end();
  });
}
