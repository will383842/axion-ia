/**
 * Exploration maison (lot 15) : pour chaque chemin, statut HTTP, `noindex` (en-tête ou balise) et
 * canonique différente de l'URL. Pause entre deux requêtes (courtoisie). Une URL en 5xx, en délai
 * ou illisible est COMPTÉE et signalée : elle n'arrête jamais le passage.
 */
import { requeteBornee, texteBorne, type Fetcher } from "./http";

export interface DepsExploration {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly chemins: ReadonlyArray<string>;
  readonly pause?: () => Promise<void>;
  readonly delaiMs?: number;
}

export interface SondeExplorationResultat {
  readonly statut: "ok" | "signale";
  readonly explorees: number;
  readonly erreursServeur: number;
  readonly injoignables: number;
  readonly statutsAnormaux: number;
  readonly noindex: number;
  readonly canoniqueDifferente: number;
  /** Échantillon (50 max) de chemins en défaut : des chemins du site, jamais d'URL externe. */
  readonly echantillon: ReadonlyArray<string>;
}

const PAUSE_MS = 150;
const dormir = () => new Promise<void>((r) => setTimeout(r, PAUSE_MS));

function norm(chemin: string): string {
  return chemin.replace(/\/+$/, "").toLowerCase() || "/";
}

export function canoniqueDe(html: string): string | null {
  const m =
    /<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)["']/i.exec(html) ??
    /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']canonical["']/i.exec(html);
  return m?.[1] ?? null;
}

export function noindexDans(html: string): boolean {
  return /<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=["'][^"']*noindex/i.test(html);
}

export async function sondeExploration(deps: DepsExploration): Promise<SondeExplorationResultat> {
  const pause = deps.pause ?? dormir;
  let erreursServeur = 0;
  let injoignables = 0;
  let statutsAnormaux = 0;
  let noindex = 0;
  let canoniqueDifferente = 0;
  const echantillon: string[] = [];
  const noter = (c: string) => {
    if (echantillon.length < 50 && !echantillon.includes(c)) echantillon.push(c);
  };
  for (const chemin of deps.chemins) {
    const r = await requeteBornee(
      deps.fetcher,
      `https://${deps.hote}${chemin}`,
      { redirect: "manual" },
      deps.delaiMs,
    );
    if (!r.ok) {
      injoignables += 1;
      noter(chemin);
    } else if (r.res.status >= 500) {
      erreursServeur += 1;
      noter(chemin);
    } else if (r.res.status !== 200) {
      statutsAnormaux += 1;
      noter(chemin);
    } else {
      const html = await texteBorne(r.res);
      const xrobots = r.res.headers.get("x-robots-tag") ?? "";
      if (/noindex/i.test(xrobots) || noindexDans(html)) {
        noindex += 1;
        noter(chemin);
      }
      const can = canoniqueDe(html);
      if (can) {
        let cheminCan: string | null = null;
        try {
          cheminCan = new URL(can, `https://${deps.hote}`).pathname;
        } catch {
          cheminCan = null;
        }
        if (cheminCan === null || norm(cheminCan) !== norm(chemin)) {
          canoniqueDifferente += 1;
          noter(chemin);
        }
      }
    }
    await pause();
  }
  const defauts = erreursServeur + injoignables + statutsAnormaux + noindex + canoniqueDifferente;
  return {
    statut: defauts > 0 ? "signale" : "ok",
    explorees: deps.chemins.length,
    erreursServeur,
    injoignables,
    statutsAnormaux,
    noindex,
    canoniqueDifferente,
    echantillon,
  };
}
