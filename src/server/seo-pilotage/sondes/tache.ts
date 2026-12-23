/**
 * Tâche « sondes » (lot 15) : sondes hors API (CrUX, Safe Browsing, HTTPS, vidéo, exploration maison).
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_SONDES_ENABLED="true"` exact, la tâche saute AVANT tout appel
 * réseau et toute écriture. Aucune migration : le dernier relevé est écrit dans `ContentGenConfig`
 * (clé `seo_sondes_dernier`), un seul document, remplacé à chaque passage.
 *
 * Règles : une clé absente = « indisponible » (jamais un zéro) ; chaque requête est bornée par un
 * délai court ; une sonde qui lève ne tue pas les autres ; un 5xx sur une URL est signalé, pas fatal.
 * Les journaux (côté worker) ne portent que des NOMBRES.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { PAGES_STRATEGIQUES } from "../inspection/priorites";
import { sondeCrux } from "./crux";
import { sondeExploration } from "./exploration";
import { HOTE_PAR_DEFAUT, requeteBornee, texteBorne, type Fetcher } from "./http";
import { sondeHttps, type LireCertificat } from "./https";
import { sondeRendu } from "./rendu";
import { sondeSafeBrowsing } from "./safe-browsing";
import { sondeVideo } from "./video";

export const CLE_CONFIG_SONDES = "seo_sondes_dernier";
/** Chemins explorés par passage (rotation quotidienne dans le sitemap). */
export const EXPLORATION_MAX = 100;
const SITEMAPS_ENFANTS_MAX = 5;
const URLS_SITEMAP_MAX = 5_000;

export function sondesActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_SONDES_ENABLED"] === "true";
}

export type IssueSondes =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      /** Statut par sonde : « ok », « signale », « indisponible » ou « erreur ». */
      readonly statuts: Readonly<Record<string, string>>;
    };

export interface DepsSondes {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetcher?: Fetcher;
  readonly pause?: () => Promise<void>;
  readonly lireCertificat?: LireCertificat;
  readonly maintenant?: () => Date;
}

function locs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1] ?? "").filter(Boolean);
}

/** URL du sitemap (index → quelques enfants). Vide si illisible : les sondes qui en ont besoin le disent. */
export async function urlsDuSitemap(fetcher: Fetcher, hote: string): Promise<string[]> {
  const r = await requeteBornee(fetcher, `https://${hote}/sitemap.xml`);
  if (!r.ok || !r.res.ok) return [];
  const xml = await texteBorne(r.res);
  if (!/<sitemapindex/i.test(xml)) return locs(xml).slice(0, URLS_SITEMAP_MAX);
  const urls: string[] = [];
  for (const enfant of locs(xml).slice(0, SITEMAPS_ENFANTS_MAX)) {
    const e = await requeteBornee(fetcher, enfant);
    if (e.ok && e.res.ok) urls.push(...locs(await texteBorne(e.res)));
    if (urls.length >= URLS_SITEMAP_MAX) break;
  }
  return urls.slice(0, URLS_SITEMAP_MAX);
}

function cheminsExplores(urls: ReadonlyArray<string>, jour: Date, hote: string): string[] {
  const chemins = [
    ...new Set(
      urls.flatMap((u) => {
        try {
          const x = new URL(u);
          return x.hostname === hote ? [x.pathname] : [];
        } catch {
          return [];
        }
      }),
    ),
  ];
  const fixes = [...PAGES_STRATEGIQUES];
  const reste = chemins.filter((c) => !fixes.includes(c));
  const decalage = reste.length
    ? (Math.floor(jour.getTime() / 86_400_000) * EXPLORATION_MAX) % reste.length
    : 0;
  const rotation = [...reste.slice(decalage), ...reste.slice(0, decalage)];
  return [...fixes, ...rotation].slice(0, EXPLORATION_MAX);
}

async function sans<T>(f: () => Promise<T>): Promise<T | { statut: "erreur" }> {
  try {
    return await f();
  } catch {
    return { statut: "erreur" };
  }
}

export async function tacheSondes(deps: DepsSondes): Promise<IssueSondes> {
  const env = deps.env ?? process.env;
  if (!sondesActives(env)) return { issue: "saute", motif: "sondes_eteintes" };
  const fetcher = deps.fetcher ?? fetch;
  const hote = HOTE_PAR_DEFAUT;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const urls = await urlsDuSitemap(fetcher, hote).catch(() => [] as string[]);

  const crux = await sans(() =>
    sondeCrux({ cle: env["CRUX_API_KEY"], fetcher, pages: PAGES_STRATEGIQUES, hote }),
  );
  const safeBrowsing = await sans(() =>
    sondeSafeBrowsing({ cle: env["SAFE_BROWSING_API_KEY"], fetcher, urls }),
  );
  const https = await sans(() =>
    sondeHttps({
      fetcher,
      hote,
      pages: PAGES_STRATEGIQUES,
      maintenant: () => maintenant,
      ...(deps.lireCertificat ? { lireCertificat: deps.lireCertificat } : {}),
    }),
  );
  const video = await sans(() => sondeVideo({ fetcher, hote }));
  const exploration = await sans(() =>
    sondeExploration({
      fetcher,
      hote,
      chemins: cheminsExplores(urls, maintenant, hote),
      ...(deps.pause ? { pause: deps.pause } : {}),
    }),
  );

  // R13 : ce que voient les robots, sur un petit échantillon de pages stratégiques.
  const rendu = await sans(() => sondeRendu({ fetcher, hote, chemins: PAGES_STRATEGIQUES }));

  const valeur = {
    releveLe: maintenant.toISOString(),
    crux,
    safeBrowsing,
    https,
    video,
    exploration,
    rendu,
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_SONDES },
    create: {
      key: CLE_CONFIG_SONDES,
      value: json,
      description: "Dernier relevé des sondes hors API (lot 15), remplacé à chaque passage.",
    },
    update: { value: json },
  });
  return {
    issue: "fait",
    statuts: {
      crux: crux.statut,
      safeBrowsing: safeBrowsing.statut,
      https: https.statut,
      video: video.statut,
      exploration: exploration.statut,
      rendu: rendu.statut,
    },
  };
}
