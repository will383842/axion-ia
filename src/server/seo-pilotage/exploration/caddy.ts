/**
 * Complément : journal d'accès Caddy (JSON) + vérification par DNS inverse (lot 16).
 *
 * Un robot qui se dit Googlebot ou Bingbot n'est retenu comme « vérifié » que si le DNS inverse de
 * son adresse rend un nom du domaine officiel ET que ce nom, résolu à son tour, redonne la même
 * adresse. Sinon il est ÉCARTÉ (compté, jamais attribué au moteur). Les robots d'IA ne publient
 * pas de domaine stable : ils ne sont pas vérifiés ici.
 *
 * Aucune adresse IP n'est conservée ni renvoyée : seuls des compteurs par robot et code sortent.
 * Les adresses distinctes vérifiées par passage sont bornées (`MAX_ADRESSES`).
 */
import { promises as dns } from "node:dns";

import { classerRobotExploration, estRobotMoteur, type RobotMoteur } from "./robots";

export const MAX_ADRESSES = 200;

const DOMAINES: Readonly<Record<RobotMoteur, readonly string[]>> = {
  googlebot: [".googlebot.com", ".google.com"],
  bingbot: [".search.msn.com"],
};

export interface Dns {
  readonly reverse: (ip: string) => Promise<string[]>;
  readonly resolve: (hote: string) => Promise<string[]>;
}

export const DNS_SYSTEME: Dns = {
  reverse: (ip) => dns.reverse(ip),
  resolve: async (hote) => {
    const [a, aaaa] = await Promise.all([
      dns.resolve4(hote).catch(() => [] as string[]),
      dns.resolve6(hote).catch(() => [] as string[]),
    ]);
    return [...a, ...aaaa];
  },
};

/** Délai propre de la vérification d'une adresse (file unique du worker). */
export const DELAI_DNS_MS = 3000;

/** DNS inverse, domaine officiel, puis aller-retour. Toute panne ou dépassement de délai : faux. */
export async function verifierRobotParDnsInverse(
  robot: RobotMoteur,
  ip: string,
  dnsImpl: Dns = DNS_SYSTEME,
): Promise<boolean> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<boolean>((resolve) => {
    minuteur = setTimeout(() => resolve(false), DELAI_DNS_MS);
  });
  try {
    return await Promise.race([verifierSansDelai(robot, ip, dnsImpl), delai]);
  } finally {
    clearTimeout(minuteur);
  }
}

async function verifierSansDelai(robot: RobotMoteur, ip: string, dnsImpl: Dns): Promise<boolean> {
  try {
    const noms = await dnsImpl.reverse(ip);
    for (const nom of noms) {
      const n = nom.toLowerCase().replace(/\.$/, "");
      if (!DOMAINES[robot].some((d) => n.endsWith(d))) continue;
      const adresses = await dnsImpl.resolve(n);
      if (adresses.includes(ip)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export interface ResultatCaddy {
  readonly verifies: ReadonlyArray<{ robot: string; code: number; nombre: number }>;
  /** Imitateurs écartés (DNS inverse faux) + adresses non vérifiées faute de budget. */
  readonly ecartes: number;
}

interface LigneCaddy {
  request?: { remote_ip?: unknown; client_ip?: unknown; headers?: Record<string, unknown> };
  status?: unknown;
}

export async function analyserJournalCaddy(
  lignes: readonly string[],
  dnsImpl: Dns = DNS_SYSTEME,
): Promise<ResultatCaddy> {
  const cache = new Map<string, boolean>();
  const cumul = new Map<string, { robot: string; code: number; nombre: number }>();
  let ecartes = 0;
  for (const brut of lignes) {
    let l: LigneCaddy;
    try {
      l = JSON.parse(brut) as LigneCaddy;
    } catch {
      continue;
    }
    const entetes = l.request?.headers ?? {};
    const uaBrut = entetes["User-Agent"] ?? entetes["user-agent"];
    const ua = Array.isArray(uaBrut) ? String(uaBrut[0] ?? "") : String(uaBrut ?? "");
    const robot = classerRobotExploration(ua);
    const code = Number(l.status);
    if (!robot || !Number.isInteger(code)) continue;
    if (!estRobotMoteur(robot)) continue; // robots d'IA : non vérifiables ici
    const ipBrute = l.request?.client_ip ?? l.request?.remote_ip;
    const ip = typeof ipBrute === "string" ? ipBrute : "";
    const cle = `${robot}|${ip}`;
    let ok = cache.get(cle);
    if (ok === undefined) {
      ok =
        ip !== "" && cache.size < MAX_ADRESSES
          ? await verifierRobotParDnsInverse(robot, ip, dnsImpl)
          : false;
      cache.set(cle, ok);
    }
    if (!ok) {
      ecartes += 1;
      continue;
    }
    const k = `${robot}|${code}`;
    const av = cumul.get(k);
    cumul.set(k, { robot, code, nombre: (av?.nombre ?? 0) + 1 });
  }
  return { verifies: [...cumul.values()], ecartes };
}
