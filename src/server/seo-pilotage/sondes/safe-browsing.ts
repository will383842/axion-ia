/**
 * Sonde Safe Browsing (lot 15) : les URL du sitemap passées à l'API Google Safe Browsing v4, par
 * lots de 500 (limite de l'API). Clé `SAFE_BROWSING_API_KEY` absente : « indisponible ».
 * Un lot en erreur (5xx, délai) est compté et signalé ; les autres lots continuent.
 * Le résultat ne garde que le NOMBRE de menaces et un échantillon de chemins du site (jamais la clé).
 */
import { requeteBornee, type Fetcher, type Indisponible } from "./http";

const URL_SB = "https://safebrowsing.googleapis.com/v4/threatMatches:find";
export const TAILLE_LOT = 500;
export const LOTS_MAX = 10;

export type SondeSafeBrowsingResultat =
  | Indisponible
  | {
      readonly statut: "ok" | "signale";
      readonly urlsControlees: number;
      readonly menaces: number;
      readonly lotsEnErreur: number;
      readonly cheminsMenaces: ReadonlyArray<string>;
    };

export interface DepsSafeBrowsing {
  readonly cle: string | undefined;
  readonly fetcher: Fetcher;
  readonly urls: ReadonlyArray<string>;
  readonly delaiMs?: number;
}

function chemin(u: string): string {
  try {
    return new URL(u).pathname;
  } catch {
    return "?";
  }
}

export async function sondeSafeBrowsing(
  deps: DepsSafeBrowsing,
): Promise<SondeSafeBrowsingResultat> {
  if (!deps.cle) return { statut: "indisponible", motif: "clé Safe Browsing absente du worker" };
  const urls = deps.urls.slice(0, TAILLE_LOT * LOTS_MAX);
  if (urls.length === 0) {
    return { statut: "indisponible", motif: "aucune URL à contrôler (sitemap illisible)" };
  }
  let menaces = 0;
  let lotsEnErreur = 0;
  const chemins: string[] = [];
  for (let i = 0; i < urls.length; i += TAILLE_LOT) {
    const lot = urls.slice(i, i + TAILLE_LOT);
    const r = await requeteBornee(
      deps.fetcher,
      `${URL_SB}?key=${encodeURIComponent(deps.cle)}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          client: { clientId: "axion-ia-pilotage", clientVersion: "1" },
          threatInfo: {
            threatTypes: [
              "MALWARE",
              "SOCIAL_ENGINEERING",
              "UNWANTED_SOFTWARE",
              "POTENTIALLY_HARMFUL_APPLICATION",
            ],
            platformTypes: ["ANY_PLATFORM"],
            threatEntryTypes: ["URL"],
            threatEntries: lot.map((url) => ({ url })),
          },
        }),
      },
      deps.delaiMs,
    );
    if (!r.ok || !r.res.ok) {
      lotsEnErreur += 1;
      continue;
    }
    try {
      const j = (await r.res.json()) as { matches?: Array<{ threat?: { url?: string } }> };
      for (const m of j.matches ?? []) {
        menaces += 1;
        if (chemins.length < 50) chemins.push(chemin(m.threat?.url ?? ""));
      }
    } catch {
      lotsEnErreur += 1;
    }
  }
  return {
    statut: menaces > 0 || lotsEnErreur > 0 ? "signale" : "ok",
    urlsControlees: urls.length,
    menaces,
    lotsEnErreur,
    cheminsMenaces: chemins,
  };
}
