/**
 * H8 — sondeur quotidien des robots, ÉTEINT par défaut (`EXPLORATION_SONDEUR_ROBOTS_ENABLED`).
 *
 * Trois mesures, sans IA, sans migration (un instantané remplacé à chaque passage sous la clé
 * `exploration_sondeur_robots` de `content_gen_config`) :
 *  1. Googlebot et Bingbot VÉRIFIÉS par les plages d'adresses officielles, d'après les statistiques
 *     Cloudflare de la veille (`verification-cloudflare.ts`) ;
 *  2. TTFB p75 d'un échantillon de 30 pages publiques (requêtes courtoises, bornées) ;
 *  3. empreinte de robots.txt (détecte une modification).
 *
 * DONNÉE PERSONNELLE : aucune adresse IP n'est stockée, journalisée ni renvoyée.
 */
import { createHash } from "node:crypto";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { PAGES_STRATEGIQUES } from "../inspection/priorites";
import { HOTE_PAR_DEFAUT, requeteBornee, texteBorne, type Fetcher } from "../sondes/http";
import { urlsDuSitemap } from "../sondes/tache";
import { verifierRobotsCloudflare, type VerificationRobots } from "./verification-cloudflare";

export { typeDeUrl, type RobotSonde, type TypeUrl } from "./verification-cloudflare";

export const CLE_SONDEUR_ROBOTS = "exploration_sondeur_robots";
export const ECHANTILLON_TTFB = 30;

function p75(valeurs: readonly number[]): number | null {
  if (valeurs.length === 0) return null;
  const t = [...valeurs].sort((a, b) => a - b);
  return t[Math.min(t.length - 1, Math.ceil(t.length * 0.75) - 1)] ?? null;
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
  /** `indisponible` : rien n'a pu être vérifié (jamais un faux « 0 »). */
  readonly verification: VerificationRobots;
  readonly ttfb: ResultatTtfb;
  readonly robotsTxt: EtatRobotsTxt;
}

export type IssueSondeurRobots =
  | { readonly tache: "sondeur-robots"; readonly issue: "saute"; readonly motif: string }
  | {
      readonly tache: "sondeur-robots";
      readonly issue: "fait";
      /** `null` : rien n'a pu être vérifié (≠ 0 robot vu). */
      readonly robots: number | null;
      readonly ttfbMesures: number;
    };

export interface DepsSondeurRobots {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetcher?: Fetcher;
  readonly maintenant?: () => Date;
  readonly pause?: () => Promise<void>;
  readonly horloge?: () => number;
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

  const verification = await verifierRobotsCloudflare({
    env,
    fetchFn: fetcher as typeof fetch,
    maintenant: () => maintenant,
  });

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
    verification,
    ttfb,
    robotsTxt: etatRobotsTxt(texte, precedent, maintenant),
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_SONDEUR_ROBOTS },
    create: {
      key: CLE_SONDEUR_ROBOTS,
      value: json,
      description: "Sondeur des robots (H8) : robots vérifiés, TTFB, robots.txt",
    },
    update: { value: json },
  });
  return {
    tache: t,
    issue: "fait",
    robots: verification.statut === "ok" ? verification.robots.length : null,
    ttfbMesures: ttfb.mesures,
  };
}
