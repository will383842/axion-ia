/**
 * Gardien des aperçus de partage (R4) : une page par gabarit, 20 au plus, chaque semaine après le
 * contrôle des images et sous le même interrupteur `CONTROLE_IMAGES_ENABLED` (éteint : saut AVANT
 * toute lecture). MESURE seulement ; seule écriture : `ContentGenConfig` clé `seo:apercus`.
 *
 * Images : seules les nôtres sont lues, sans suivre de redirection, et la lecture s'arrête au plafond.
 */
import sharp from "sharp";

import type { PrismaClient } from "../../../../prisma/generated/client";

import { HOTE_SITE, TAILLE_HTML_MAX } from "../citabilite/score";
import { controleImagesActif } from "../images/tache";
import {
  analyserApercu,
  balise,
  choisirPages,
  imageChezNous,
  POIDS_MAX,
  type ImageLue,
  type MotifApercu,
} from "./analyse";

export const CLE_CONFIG_APERCUS = "seo:apercus";
const TIMEOUT_MS = 20_000;
const PAUSE_MS = 250;
const AGENT = "AxionIA-ControleImages/1.0";

export interface ReleveApercu {
  readonly gabarit: string;
  readonly chemin: string;
  /** `false` : page illisible. Elle n'est jamais comptée comme bonne. */
  readonly mesuree: boolean;
  readonly motifs: readonly MotifApercu[];
}

export interface InstantaneApercus {
  readonly calculeLe: string;
  readonly releves: readonly ReleveApercu[];
}

export interface DepsApercus {
  readonly prisma: Pick<PrismaClient, "siteRoute" | "contentGenConfig">;
  readonly lirePage?: (url: string) => Promise<string | null>;
  readonly lireImage?: (url: string) => Promise<ImageLue>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly attendre?: (ms: number) => Promise<void>;
}

async function lirePagePublique(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": AGENT },
    });
    return r.status === 200 ? (await r.text()).slice(0, TAILLE_HTML_MAX) : null;
  } catch {
    return null;
  }
}

/** Au plus un peu plus de `POIDS_MAX` octets lus : au-delà, on sait déjà que c'est trop lourd. */
export async function lireImageBornee(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ImageLue> {
  const vide = { octets: 0, largeur: null, hauteur: null, format: null };
  try {
    const r = await fetchImpl(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": AGENT },
    });
    if (r.status !== 200 || !r.body) return { statut: r.status, ...vide };
    const lecteur = r.body.getReader();
    const morceaux: Uint8Array[] = [];
    let octets = 0;
    while (octets <= POIDS_MAX) {
      const { done, value } = await lecteur.read();
      if (done) break;
      morceaux.push(value);
      octets += value.length;
    }
    await lecteur.cancel().catch(() => {});
    try {
      // L'en-tête suffit : un fichier coupé au plafond donne encore ses dimensions.
      const m = await sharp(Buffer.concat(morceaux)).metadata();
      return {
        statut: 200,
        octets,
        largeur: m.width ?? null,
        hauteur: m.height ?? null,
        format: m.format ?? null,
      };
    } catch {
      return { statut: 200, ...vide, octets };
    }
  } catch {
    return { statut: 0, ...vide };
  }
}

export type IssueApercus =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly pages: number;
      readonly enDefaut: number;
      readonly nonMesurees: number;
    };

export async function tacheApercus(deps: DepsApercus): Promise<IssueApercus> {
  if (!controleImagesActif(deps.env ?? process.env)) {
    return { issue: "saute", motif: "controle_images_eteint" };
  }
  const lirePage = deps.lirePage ?? lirePagePublique;
  const lireImage = deps.lireImage ?? lireImageBornee;
  const attendre = deps.attendre ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const routes = await deps.prisma.siteRoute.findMany({
    where: {
      isIndexable: true,
      status: "live",
      visibility: "public",
      removedAt: null,
      pathRendered: { startsWith: "/fr" },
    },
    select: { pathRendered: true },
    orderBy: [{ gscImpressions: { sort: "desc", nulls: "last" } }, { pathRendered: "asc" }],
    take: 5_000,
  });
  const choisies = choisirPages(
    routes
      .map((r) => r.pathRendered)
      .filter((c): c is string => typeof c === "string" && /^\/fr(\/[^?#]*)?$/.test(c)),
  );
  if (choisies.length === 0) return { issue: "saute", motif: "aucune_page" };

  const releves: ReleveApercu[] = [];
  for (const { gabarit, chemin } of choisies) {
    const html = await lirePage(`https://${HOTE_SITE}${chemin}`);
    if (html === null) releves.push({ gabarit, chemin, mesuree: false, motifs: [] });
    else {
      const og = balise(html, "og:image");
      const url = og ? imageChezNous(og) : null;
      const image = url ? await lireImage(url) : null;
      releves.push({
        gabarit,
        chemin,
        mesuree: true,
        motifs: analyserApercu(html, chemin, image),
      });
    }
    await attendre(PAUSE_MS);
  }
  if (releves.every((r) => !r.mesuree)) return { issue: "saute", motif: "aucune_page_lue" };

  const valeur = JSON.parse(
    JSON.stringify({ calculeLe: (deps.maintenant ?? (() => new Date()))().toISOString(), releves }),
  ) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_APERCUS },
    update: { value: valeur },
    create: {
      key: CLE_CONFIG_APERCUS,
      value: valeur,
      description: "Aperçus de partage, une page par gabarit (R4, lecture seule)",
    },
  });
  return {
    issue: "fait",
    pages: releves.length,
    enDefaut: releves.filter((r) => r.motifs.length > 0).length,
    nonMesurees: releves.filter((r) => !r.mesuree).length,
  };
}
