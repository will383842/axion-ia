/**
 * Contrôle vidéo (lot 15) : chaque fichier vidéo et chaque vignette déclarés dans
 * `/sitemap-videos.xml` doit répondre 2xx à un HEAD. Sitemap injoignable : « indisponible ».
 * Borné à 60 ressources par passage ; un 5xx sur une ressource est compté, pas fatal.
 */
import { requeteBornee, texteBorne, type Fetcher, type Indisponible } from "./http";

export const RESSOURCES_MAX = 60;

export type SondeVideoResultat =
  | Indisponible
  | { readonly statut: "ok" | "signale"; readonly controlees: number; readonly casses: number };

export interface DepsVideo {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly delaiMs?: number;
}

export function ressourcesVideo(xml: string): string[] {
  const out = new Set<string>();
  for (const m of xml.matchAll(
    /<video:(?:content_loc|player_loc|thumbnail_loc)>\s*([^<\s]+)\s*<\/video:(?:content_loc|player_loc|thumbnail_loc)>/gi,
  )) {
    if (m[1]) out.add(m[1]);
  }
  return [...out];
}

export async function sondeVideo(deps: DepsVideo): Promise<SondeVideoResultat> {
  const s = await requeteBornee(
    deps.fetcher,
    `https://${deps.hote}/sitemap-videos.xml`,
    {},
    deps.delaiMs,
  );
  // 404 VOULU : la route du plan le rend tant qu'aucune vidéo n'est publiée.
  if (s.ok && s.res.status === 404) {
    return { statut: "indisponible", motif: "plan vidéo en 404 : aucune vidéo publiée" };
  }
  if (!s.ok || !s.res.ok) return { statut: "indisponible", motif: "sitemap vidéo injoignable" };
  const ressources = ressourcesVideo(await texteBorne(s.res)).slice(0, RESSOURCES_MAX);
  if (ressources.length === 0) {
    return { statut: "indisponible", motif: "aucune ressource vidéo à contrôler" };
  }
  let casses = 0;
  for (const url of ressources) {
    let r = await requeteBornee(deps.fetcher, url, { method: "HEAD" }, deps.delaiMs);
    // Certains serveurs refusent HEAD (405/501) : un GET tranche, sans compter un faux cassé.
    if (r.ok && (r.res.status === 405 || r.res.status === 501)) {
      r = await requeteBornee(deps.fetcher, url, { method: "GET" }, deps.delaiMs);
    }
    if (!r.ok || r.res.status < 200 || r.res.status >= 300) casses += 1;
  }
  return { statut: casses > 0 ? "signale" : "ok", controlees: ressources.length, casses };
}
