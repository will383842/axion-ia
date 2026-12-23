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
  /**
   * Chemins du plan du site (sitemaps). Seuls ces chemins sont recontrôlés en cas de 404 ou de
   * noindex ; une URL hors plan n'est jamais recontrôlée ni revalidée. Absent = pas de recontrôle.
   */
  readonly plan?: ReadonlySet<string>;
  /** Chemins qui DOIVENT répondre 404 (dernière page de pagination + 1) : un autre statut est signalé. */
  readonly attendus404?: ReadonlyArray<string>;
  /** Reçoit chaque corps 200 lu (réutilisé par la sentinelle : pas de seconde lecture). */
  readonly surCorps?: (chemin: string, html: string) => void;
  /** Attente avant le recontrôle (120 s par défaut). */
  readonly attendre?: (ms: number) => Promise<void>;
  /** Revalidation de l'origine (POST /api/internal/revalidate) ; rend « true » si acceptée. */
  readonly revalider?: (chemin: string) => Promise<boolean>;
}

/** Délai avant le recontrôle d'une URL du plan en 404 ou noindex. */
export const DELAI_RECONTROLE_MS = 120_000;
/** Plafond d'URL recontrôlées par passage (chaque recontrôle coûte jusqu'à deux requêtes). */
export const RECONTROLE_MAX = 20;

/** Défaut persistant après revalidation : de quoi alerter (chemin et cf-cache-status, rien d'autre). */
export interface DefautConfirme {
  readonly chemin: string;
  /** « 404 », « noindex », « statut » (autre statut que 200 : 410, 500…) ou « injoignable » (délai, coupure). */
  readonly motif: "404" | "noindex" | "statut" | "injoignable";
  readonly cfCacheStatus: string;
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
  /** URL du plan encore en 404 ou noindex après recontrôle et revalidation (alerte). */
  readonly defautsConfirmes: ReadonlyArray<DefautConfirme>;
  /** Chemins « dernière page + 1 » qui n'ont pas répondu 404. */
  readonly paginationSans404: ReadonlyArray<string>;
  /** Candidats au recontrôle laissés de côté au-delà de RECONTROLE_MAX (0 si tous recontrôlés). */
  readonly recontroleAbandonnes: number;
}

const PAUSE_MS = 150;
const dormirMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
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

interface Controle {
  readonly statut: number | null;
  readonly noindex: boolean;
  readonly cf: string;
}

async function controler(deps: DepsExploration, chemin: string): Promise<Controle> {
  const r = await requeteBornee(
    deps.fetcher,
    `https://${deps.hote}${chemin}`,
    { redirect: "manual" },
    deps.delaiMs,
  );
  if (!r.ok) return { statut: null, noindex: false, cf: "absent" };
  const cf = r.res.headers.get("cf-cache-status") ?? "absent";
  if (r.res.status !== 200) return { statut: r.res.status, noindex: false, cf };
  const html = await texteBorne(r.res);
  const xrobots = r.res.headers.get("x-robots-tag") ?? "";
  return { statut: 200, noindex: /noindex/i.test(xrobots) || noindexDans(html), cf };
}

/** Seul « 200 sans noindex » est sain ; tout le reste est un défaut. */
function motifDe(c: Controle): DefautConfirme["motif"] | null {
  if (c.statut === null) return "injoignable";
  // 429 : notre propre débit, pas un défaut de la page.
  if (c.statut === 429) return null;
  if (c.statut === 404) return "404";
  if (c.statut !== 200) return "statut";
  return c.noindex ? "noindex" : null;
}

export async function sondeExploration(deps: DepsExploration): Promise<SondeExplorationResultat> {
  const pause = deps.pause ?? dormir;
  let erreursServeur = 0;
  let injoignables = 0;
  let statutsAnormaux = 0;
  let noindex = 0;
  let canoniqueDifferente = 0;
  const echantillon: string[] = [];
  const candidats: string[] = [];
  const candidat = (c: string) => {
    if (deps.plan?.has(c) && !candidats.includes(c)) candidats.push(c);
  };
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
      if (r.res.status === 404) candidat(chemin);
    } else {
      const html = await texteBorne(r.res);
      deps.surCorps?.(chemin, html);
      const xrobots = r.res.headers.get("x-robots-tag") ?? "";
      if (/noindex/i.test(xrobots) || noindexDans(html)) {
        noindex += 1;
        noter(chemin);
        candidat(chemin);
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
  const defautsConfirmes: DefautConfirme[] = [];
  const paginationSans404: string[] = [];
  for (const chemin of deps.attendus404 ?? []) {
    const c = await controler(deps, chemin);
    if (c.statut !== null && c.statut !== 404) {
      paginationSans404.push(chemin);
      noter(chemin);
    }
    await pause();
  }

  // Recontrôle : seulement les URL DU PLAN en 404 ou noindex (jamais une URL hors plan).
  if (candidats.length > 0) {
    await (deps.attendre ?? dormirMs)(DELAI_RECONTROLE_MS);
    for (const chemin of candidats.slice(0, RECONTROLE_MAX)) {
      let c = await controler(deps, chemin);
      await pause();
      if (!motifDe(c)) continue;
      if (deps.revalider) {
        await deps.revalider(chemin).catch(() => false);
        c = await controler(deps, chemin);
        await pause();
      }
      const motif = motifDe(c);
      if (motif) defautsConfirmes.push({ chemin, motif, cfCacheStatus: c.cf });
    }
  }

  const defauts =
    erreursServeur +
    injoignables +
    statutsAnormaux +
    noindex +
    canoniqueDifferente +
    paginationSans404.length;
  return {
    statut: defauts > 0 ? "signale" : "ok",
    explorees: deps.chemins.length,
    erreursServeur,
    injoignables,
    statutsAnormaux,
    noindex,
    canoniqueDifferente,
    echantillon,
    defautsConfirmes,
    paginationSans404,
    recontroleAbandonnes: Math.max(0, candidats.length - RECONTROLE_MAX),
  };
}
