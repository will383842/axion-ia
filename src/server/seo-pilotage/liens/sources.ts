/**
 * Lot 21 · Sources RÉELLES de la tâche « liens », injectées par `worker.ts` (imports paresseux).
 *
 * - graphe interne : routes publiques `SiteRoute` + leur HTML public (aucun JS), borné en pages
 *   (`PAGES_MAX`) et en durée (`DELAI_MAX_MS`) ; `null` si rien n'a pu être lu ;
 * - CSV GSC : déposé dans `ContentGenConfig`, clé `seo_liens_csv_gsc` (chaîne, ou `{ csv }`) ;
 * - liens entrants : client Bing (`GetLinkCounts`) ; `null` si indisponible.
 *
 * Lecture seule, aucune migration. Jamais d'URL dans les journaux : aucun journal ici.
 */
import type { Prisma, PrismaClient } from "../../../../prisma/generated/client";

import { HOTE_SITE } from "../citabilite/score";
// Lecture HTML publique déjà vérifiée (200 en HTML, sans redirection, taille bornée) : pas de 2e `fetch` ici.
import { lireHtmlPublic, lireStatutEtHtmlPublic } from "../citabilite/tache";
import type { EtatCompact, LecturePage, StockageEtatLiens } from "./rotation";
import type { PageInterne } from "./tache";

export const CLE_CONFIG_CSV_LIENS = "seo_liens_csv_gsc";
/** État de la rotation (forme compacte, `rotation.ts`), dans `ContentGenConfig`. */
export const CLE_CONFIG_ETAT_LIENS = "seo_liens_etat_rotation";
export const PAGES_MAX = 300;
export const DELAI_MAX_MS = 5 * 60_000;
const PAUSE_MS = 200;
const CSV_TAILLE_MAX = 5_000_000;

/** Chemins internes cités par les `<a href>` d'un HTML (externes, ancres, mailto retirés). */
export function extraireLiensInternes(html: string): string[] {
  const vus = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const brut = (m[1] ?? m[2] ?? "").trim();
    let chemin: string | null = null;
    if (brut.startsWith("/") && !brut.startsWith("//")) chemin = brut;
    else {
      try {
        const u = new URL(brut);
        if (/^https?:$/.test(u.protocol) && u.hostname.replace(/^www\./, "") === HOTE_SITE) {
          chemin = u.pathname + u.search;
        }
      } catch {
        /* lien relatif sans slash, mailto, ancre : ignoré */
      }
    }
    if (!chemin) continue;
    const propre = chemin.split(/[?#]/, 1)[0] ?? "";
    if (propre) vus.add(propre.length > 1 ? propre.replace(/\/+$/, "") : propre);
  }
  return [...vus];
}

/** Pages du plan : routes publiques, indexables et vivantes sous « /fr » ; `take` borne la lecture. */
async function cheminsDuPlan(
  prisma: Pick<PrismaClient, "siteRoute">,
  take?: number,
): Promise<string[]> {
  const routes = await prisma.siteRoute.findMany({
    where: {
      isIndexable: true,
      status: "live",
      visibility: "public",
      removedAt: null,
      pathRendered: { startsWith: "/fr" },
    },
    select: { pathRendered: true },
    orderBy: { gscImpressions: { sort: "desc", nulls: "last" } },
    ...(take === undefined ? {} : { take }),
  });
  return [
    ...new Set(
      routes
        .map((r) => r.pathRendered)
        .filter((p): p is string => typeof p === "string" && /^\/fr(\/|$)/.test(p)),
    ),
  ];
}

/** Plan COMPLET de la rotation (aucune borne à 300) ; `null` si aucune page. */
export async function lirePlanReel(deps: {
  readonly prisma: Pick<PrismaClient, "siteRoute">;
}): Promise<string[] | null> {
  const chemins = await cheminsDuPlan(deps.prisma);
  return chemins.length > 0 ? chemins : null;
}

/**
 * Lecture d'une page pour la rotation : statut RÉEL (3xx et 4xx rendus tels quels, sans suivre
 * la redirection) et liens internes extraits par `extraireLiensInternes` (normalisés : sans
 * requête, ancre ni barre finale). `null` seulement si la page est illisible (réseau, 5xx).
 */
export async function lirePageReelle(
  chemin: string,
  deps: {
    readonly lire?: (url: string) => Promise<{ status: number; html: string | null } | null>;
    readonly attendre?: (ms: number) => Promise<void>;
  } = {},
): Promise<LecturePage | null> {
  const attendre = deps.attendre ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const lire = deps.lire ?? lireStatutEtHtmlPublic;
  const r = await lire(`https://${HOTE_SITE}${chemin}`);
  await attendre(PAUSE_MS);
  if (r === null || r.status >= 500 || r.status < 100) return null;
  return {
    statut: r.status,
    liens: r.status === 200 && r.html !== null ? extraireLiensInternes(r.html) : [],
  };
}

/** Stockage de l'état de rotation dans `ContentGenConfig` (aucune migration). */
export function stockageEtatLiensReel(deps: {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
}): StockageEtatLiens {
  return {
    lire: async () =>
      (await deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_ETAT_LIENS } }))
        ?.value ?? null,
    ecrire: async (etat: EtatCompact) => {
      const value = etat as unknown as Prisma.InputJsonValue;
      await deps.prisma.contentGenConfig.upsert({
        where: { key: CLE_CONFIG_ETAT_LIENS },
        create: { key: CLE_CONFIG_ETAT_LIENS, value },
        update: { value },
      });
    },
  };
}

export interface DepsGraphe {
  readonly prisma: Pick<PrismaClient, "siteRoute">;
  readonly lireHtml?: (url: string) => Promise<string | null>;
  readonly attendre?: (ms: number) => Promise<void>;
  readonly horloge?: () => number;
  readonly delaiMaxMs?: number;
}

export async function lireGrapheInterneReel(
  deps: DepsGraphe,
): Promise<ReadonlyArray<PageInterne> | null> {
  const lireHtml = deps.lireHtml ?? lireHtmlPublic;
  const attendre = deps.attendre ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const horloge = deps.horloge ?? Date.now;
  const delai = deps.delaiMaxMs ?? DELAI_MAX_MS;

  const chemins = await cheminsDuPlan(deps.prisma, PAGES_MAX);
  const debut = horloge();
  const pages: PageInterne[] = [];
  for (const chemin of chemins) {
    if (horloge() - debut >= delai) break;
    const html = await lireHtml(`https://${HOTE_SITE}${chemin}`);
    if (html !== null) pages.push({ chemin, liens: extraireLiensInternes(html) });
    await attendre(PAUSE_MS);
  }
  return pages.length > 0 ? pages : null;
}

export async function lireCsvDepose(deps: {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
}): Promise<string | null> {
  const ligne = await deps.prisma.contentGenConfig.findUnique({
    where: { key: CLE_CONFIG_CSV_LIENS },
  });
  const v: unknown = ligne?.value;
  const csv =
    typeof v === "string"
      ? v
      : typeof v === "object" && v !== null && typeof (v as { csv?: unknown }).csv === "string"
        ? (v as { csv: string }).csv
        : null;
  if (csv === null || csv.trim() === "") return null;
  return csv.length > CSV_TAILLE_MAX ? null : csv;
}

export async function lireLiensEntrantsBingReel(deps: {
  readonly lire: () => Promise<ReadonlyArray<{ url: string; liens: number }> | null>;
}): Promise<ReadonlyArray<{ page: string; liens: number }> | null> {
  const l = await deps.lire();
  if (l === null) return null;
  const out: Array<{ page: string; liens: number }> = [];
  for (const { url, liens } of l) {
    try {
      const u = new URL(url);
      if (u.hostname.replace(/^www\./, "") === HOTE_SITE) out.push({ page: u.pathname, liens });
    } catch {
      /* URL illisible : ignorée */
    }
  }
  return out;
}
