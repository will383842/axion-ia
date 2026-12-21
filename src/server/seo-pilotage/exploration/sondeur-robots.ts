/**
 * H8 — sondeur quotidien des robots, ÉTEINT par défaut (`EXPLORATION_SONDEUR_ROBOTS_ENABLED`).
 *
 * Trois mesures, sans IA, sans migration (un instantané remplacé à chaque passage sous la clé
 * `exploration_sondeur_robots` de `content_gen_config`) :
 *  1. journal d'accès Caddy (`EXPLORATION_CADDY_LOG`, fin du fichier bornée) : Googlebot et Bingbot
 *     VÉRIFIÉS par DNS inverse (imitateurs écartés), robots d'IA « déclarés » ; par robot : requêtes
 *     par type d'adresse (page, `?_rsc=`, fichiers pour les IA, fichier de plan, autre), refus 403/429, erreurs
 *     5xx, durée de réponse p75 ;
 *  2. TTFB p75 d'un échantillon de 30 pages publiques (requêtes courtoises, bornées) ;
 *  3. empreinte de robots.txt (détecte une modification).
 *
 * DONNÉE PERSONNELLE : une adresse IP n'est lue que pour la vérification DNS, en mémoire ; elle
 * n'est ni stockée, ni journalisée, ni renvoyée. Le chemin et la requête sont classés puis jetés :
 * seuls des compteurs et des durées sortent d'ici.
 */
import { createHash } from "node:crypto";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { PAGES_STRATEGIQUES } from "../inspection/priorites";
import { HOTE_PAR_DEFAUT, requeteBornee, texteBorne, type Fetcher } from "../sondes/http";
import { urlsDuSitemap } from "../sondes/tache";
import { DNS_SYSTEME, MAX_ADRESSES, verifierRobotParDnsInverse, type Dns } from "./caddy";
import { classerRobotExploration, estRobotMoteur, type RobotMoteur } from "./robots";
import { lireFinJournal } from "./tache";

export const CLE_SONDEUR_ROBOTS = "exploration_sondeur_robots";
export const ECHANTILLON_TTFB = 30;
/** Au-delà, on arrête de garder des durées en mémoire (le journal est déjà borné à 5 Mo). */
const DUREES_MAX = 20_000;

export type TypeUrl = "page" | "rsc" | "fichiers-ia" | "plan" | "autre";

/** Classe une adresse reçue (chemin + requête) ; la valeur brute n'est jamais conservée. */
export function typeDeUrl(uri: string): TypeUrl {
  let chemin: string;
  let requete: string;
  try {
    const u = new URL(uri, "https://x.invalid");
    chemin = u.pathname;
    requete = u.search;
  } catch {
    return "autre";
  }
  if (/[?&]_rsc=/.test(requete)) return "rsc";
  // Fichiers écrits pour les IA (P-ia-11) : comptés à part du plan technique.
  if (
    chemin.startsWith("/api/markdown/") ||
    chemin === "/llms.txt" ||
    chemin === "/llms-full.txt"
  ) {
    return "fichiers-ia";
  }
  if (
    chemin === "/robots.txt" ||
    /^\/sitemap[^/]*\.xml$/.test(chemin) ||
    chemin.startsWith("/sitemaps/")
  ) {
    return "plan";
  }
  if (
    chemin.startsWith("/_next/") ||
    chemin.startsWith("/api/") ||
    /\.[a-z0-9]{2,5}$/i.test(chemin)
  ) {
    return "autre";
  }
  return "page";
}

export interface RobotSonde {
  readonly robot: string;
  /** Vrai : DNS inverse concordant (Googlebot, Bingbot). Faux : robot d'IA, user-agent déclaratif. */
  readonly verifie: boolean;
  readonly total: number;
  readonly parType: Readonly<Record<TypeUrl, number>>;
  /** 403 et 429 : le site a refusé un robot. */
  readonly refus: number;
  readonly erreurs5xx: number;
  readonly dureeP75Ms: number | null;
}

export interface ResultatJournalRobots {
  readonly robots: readonly RobotSonde[];
  /** Imitateurs de Googlebot/Bingbot (ou adresses non vérifiées faute de budget) : jamais attribués. */
  readonly ecartes: number;
}

function p75(valeurs: readonly number[]): number | null {
  if (valeurs.length === 0) return null;
  const t = [...valeurs].sort((a, b) => a - b);
  return t[Math.min(t.length - 1, Math.ceil(t.length * 0.75) - 1)] ?? null;
}

interface LigneJournal {
  request?: {
    uri?: unknown;
    client_ip?: unknown;
    remote_ip?: unknown;
    headers?: Record<string, unknown>;
  };
  status?: unknown;
  duration?: unknown;
}

/** Vérifications DNS inverses simultanées (3 s au plus chacune). */
export const PARALLELISME_DNS = 5;

interface Cumul {
  verifie: boolean;
  total: number;
  parType: Record<TypeUrl, number>;
  refus: number;
  erreurs5xx: number;
  durees: number[];
}

export async function analyserJournalRobots(
  lignes: readonly string[],
  dnsImpl: Dns = DNS_SYSTEME,
): Promise<ResultatJournalRobots> {
  const verifications = new Map<string, boolean>();
  const cumuls = new Map<string, Cumul>();
  let ecartes = 0;
  const analysees: LigneJournal[] = [];
  for (const brut of lignes) {
    try {
      analysees.push(JSON.parse(brut) as LigneJournal);
    } catch {
      continue;
    }
  }
  // Vérifications DNS inverses par lots de PARALLELISME_DNS ; la clé (avec l'IP) ne
  // vit que dans cette Map locale, jamais écrite ni journalisée.
  const aVerifier: Array<[string, RobotMoteur, string]> = [];
  for (const l of analysees) {
    const entetes = l.request?.headers ?? {};
    const uaBrut = entetes["User-Agent"] ?? entetes["user-agent"];
    const robot = classerRobotExploration(
      Array.isArray(uaBrut) ? String(uaBrut[0] ?? "") : String(uaBrut ?? ""),
    );
    if (!robot || !Number.isInteger(Number(l.status)) || !estRobotMoteur(robot)) continue;
    const ipBrute = l.request?.client_ip ?? l.request?.remote_ip;
    const ip = typeof ipBrute === "string" ? ipBrute : "";
    const cle = `${robot}|${ip}`;
    if (ip === "" || verifications.has(cle) || aVerifier.some((a) => a[0] === cle)) continue;
    if (aVerifier.length < MAX_ADRESSES) aVerifier.push([cle, robot, ip]);
  }
  for (let i = 0; i < aVerifier.length; i += PARALLELISME_DNS) {
    const lot = aVerifier.slice(i, i + PARALLELISME_DNS);
    const rendus = await Promise.all(
      lot.map(([, robot, ip]) => verifierRobotParDnsInverse(robot, ip, dnsImpl).catch(() => false)),
    );
    lot.forEach(([cle], k) => verifications.set(cle, rendus[k] === true));
  }
  for (const l of analysees) {
    const entetes = l.request?.headers ?? {};
    const uaBrut = entetes["User-Agent"] ?? entetes["user-agent"];
    const ua = Array.isArray(uaBrut) ? String(uaBrut[0] ?? "") : String(uaBrut ?? "");
    const robot = classerRobotExploration(ua);
    const code = Number(l.status);
    if (!robot || !Number.isInteger(code)) continue;
    const moteur = estRobotMoteur(robot);
    if (moteur) {
      const ipBrute = l.request?.client_ip ?? l.request?.remote_ip;
      const ip = typeof ipBrute === "string" ? ipBrute : "";
      const cle = `${robot}|${ip}`;
      const ok = verifications.get(cle) === true;
      if (!ok) {
        ecartes += 1;
        continue;
      }
    }
    const c =
      cumuls.get(robot) ??
      ({
        verifie: moteur,
        total: 0,
        parType: { page: 0, rsc: 0, "fichiers-ia": 0, plan: 0, autre: 0 },
        refus: 0,
        erreurs5xx: 0,
        durees: [],
      } satisfies Cumul);
    c.total += 1;
    c.parType[typeDeUrl(typeof l.request?.uri === "string" ? l.request.uri : "")] += 1;
    if (code === 403 || code === 429) c.refus += 1;
    if (code >= 500 && code < 600) c.erreurs5xx += 1;
    const d = Number(l.duration);
    if (Number.isFinite(d) && d >= 0 && c.durees.length < DUREES_MAX) c.durees.push(d * 1000);
    cumuls.set(robot, c);
  }
  const robots = [...cumuls.entries()]
    .map(([robot, c]): RobotSonde => {
      const p = p75(c.durees);
      return {
        robot,
        verifie: c.verifie,
        total: c.total,
        parType: c.parType,
        refus: c.refus,
        erreurs5xx: c.erreurs5xx,
        dureeP75Ms: p === null ? null : Math.round(p),
      };
    })
    .sort((a, b) => (a.robot < b.robot ? -1 : 1));
  return { robots, ecartes };
}

export interface ResultatTtfb {
  readonly mesures: number;
  readonly echecs: number;
  readonly p75Ms: number | null;
}

/** TTFB = délai jusqu'aux en-têtes de réponse (corps abandonné), sans suivre les redirections. */
export async function mesurerTtfb(deps: {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly chemins: readonly string[];
  readonly horloge?: () => number;
  readonly pause?: () => Promise<void>;
}): Promise<ResultatTtfb> {
  const horloge = deps.horloge ?? (() => performance.now());
  const pause = deps.pause ?? (() => new Promise<void>((r) => setTimeout(r, 150)));
  const durees: number[] = [];
  let echecs = 0;
  for (const chemin of deps.chemins) {
    const t0 = horloge();
    const r = await requeteBornee(deps.fetcher, `https://${deps.hote}${chemin}`, {
      redirect: "manual",
      headers: { "user-agent": "AxionIA-SondeurRobots/1.0 (+https://axion-ia.com)" },
    });
    const dt = horloge() - t0;
    if (!r.ok || r.res.status < 200 || r.res.status >= 300) echecs += 1;
    else durees.push(dt);
    if (r.ok) await r.res.body?.cancel().catch(() => undefined);
    await pause();
  }
  const p = p75(durees);
  return { mesures: durees.length, echecs, p75Ms: p === null ? null : Math.round(p) };
}

/** 12 pages stratégiques puis des pages du plan, tournantes d'un jour à l'autre. */
export function echantillonTtfb(urls: readonly string[], jour: Date, hote: string): string[] {
  const fixes = [...PAGES_STRATEGIQUES];
  const autres = [
    ...new Set(
      urls.flatMap((u) => {
        try {
          const x = new URL(u);
          return x.hostname === hote && !fixes.includes(x.pathname) ? [x.pathname] : [];
        } catch {
          return [];
        }
      }),
    ),
  ];
  const reste = ECHANTILLON_TTFB - fixes.length;
  const decalage = autres.length
    ? (Math.floor(jour.getTime() / 86_400_000) * reste) % autres.length
    : 0;
  return [...fixes, ...autres.slice(decalage), ...autres.slice(0, decalage)].slice(
    0,
    ECHANTILLON_TTFB,
  );
}

export interface EtatRobotsTxt {
  /** 16 premiers caractères hexadécimaux du SHA-256 ; `null` si robots.txt est illisible. */
  readonly empreinte: string | null;
  /** Date du dernier changement d'empreinte constaté (ISO) ; `null` tant qu'aucun n'a été vu. */
  readonly modifieLe: string | null;
}

export function etatRobotsTxt(
  texte: string | null,
  precedent: EtatRobotsTxt | null,
  maintenant: Date,
): EtatRobotsTxt {
  if (texte === null) return precedent ?? { empreinte: null, modifieLe: null };
  const empreinte = createHash("sha256").update(texte).digest("hex").slice(0, 16);
  if (!precedent || precedent.empreinte === null) return { empreinte, modifieLe: null };
  if (precedent.empreinte === empreinte) return precedent;
  return { empreinte, modifieLe: maintenant.toISOString() };
}

export interface InstantaneSondeurRobots {
  readonly mesureLe: string;
  readonly caddy: ResultatJournalRobots | null;
  readonly ttfb: ResultatTtfb;
  readonly robotsTxt: EtatRobotsTxt;
}

export type IssueSondeurRobots =
  | { readonly tache: "sondeur-robots"; readonly issue: "saute"; readonly motif: string }
  | {
      readonly tache: "sondeur-robots";
      readonly issue: "fait";
      readonly robots: number;
      readonly ttfbMesures: number;
    };

export interface DepsSondeurRobots {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetcher?: Fetcher;
  readonly maintenant?: () => Date;
  readonly dns?: Dns;
  readonly pause?: () => Promise<void>;
  readonly horloge?: () => number;
  /** Lecture de la fin du journal ; `null` si illisible. */
  readonly lireJournal?: (chemin: string) => Promise<string[] | null>;
}

export async function tacheSondeurRobots(deps: DepsSondeurRobots): Promise<IssueSondeurRobots> {
  const t = "sondeur-robots" as const;
  const env = deps.env ?? process.env;
  if (env["EXPLORATION_SONDEUR_ROBOTS_ENABLED"] !== "true") {
    return { tache: t, issue: "saute", motif: "sondeur_robots_eteint" };
  }
  const fetcher = deps.fetcher ?? fetch;
  const hote = HOTE_PAR_DEFAUT;
  const maintenant = (deps.maintenant ?? (() => new Date()))();

  const chemin = env["EXPLORATION_CADDY_LOG"];
  const lignes = chemin ? await (deps.lireJournal ?? lireFinJournal)(chemin) : null;
  const caddy = lignes === null ? null : await analyserJournalRobots(lignes, deps.dns);

  const urls = await urlsDuSitemap(fetcher, hote).catch(() => [] as string[]);
  const ttfb = await mesurerTtfb({
    fetcher,
    hote,
    chemins: echantillonTtfb(urls, maintenant, hote),
    ...(deps.pause ? { pause: deps.pause } : {}),
    ...(deps.horloge ? { horloge: deps.horloge } : {}),
  });

  const r = await requeteBornee(fetcher, `https://${hote}/robots.txt`);
  const texte = r.ok && r.res.ok ? await texteBorne(r.res) : null;
  const ancien = await deps.prisma.contentGenConfig.findUnique({
    where: { key: CLE_SONDEUR_ROBOTS },
  });
  const precedent =
    (ancien?.value as { robotsTxt?: EtatRobotsTxt } | null | undefined)?.robotsTxt ?? null;

  const valeur: InstantaneSondeurRobots = {
    mesureLe: maintenant.toISOString(),
    caddy,
    ttfb,
    robotsTxt: etatRobotsTxt(texte, precedent, maintenant),
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_SONDEUR_ROBOTS },
    create: {
      key: CLE_SONDEUR_ROBOTS,
      value: json,
      description: "Sondeur des robots (H8) : journal Caddy vérifié, TTFB, robots.txt",
    },
    update: { value: json },
  });
  return { tache: t, issue: "fait", robots: caddy?.robots.length ?? 0, ttfbMesures: ttfb.mesures };
}
