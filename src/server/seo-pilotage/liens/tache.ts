/**
 * Lot 21 · « Liens branchés » : graphe des liens internes (pages orphelines, profondeur), liens
 * entrants Bing, export CSV Search Console déposé à la main.
 *
 * ÉTEINT PAR DÉFAUT : sans `LIENS_PILOTAGE_ENABLED="true"` exact, la tâche saute AVANT toute lecture.
 * Aucune écriture en base, aucune migration : le résultat est un décompte, journalisé par le worker.
 * Les sources sont INJECTÉES (le worker n'importe ni le robot d'exploration ni le client Bing).
 * Une source absente ou en échec donne « indisponible », jamais zéro ni « tout va bien ».
 * Jamais d'URL dans le résultat ni dans les journaux : des nombres et des motifs fixes seulement.
 */
import { lireExportGsc } from "./csv-gsc";

export interface PageInterne {
  /** Chemin interne (`/fr/...`). */
  readonly chemin: string;
  /** Cibles des liens sortants ; les liens externes sont ignorés. */
  readonly liens: readonly string[];
}

export interface SourcesLiens {
  /** `null` = graphe indisponible. */
  readonly lireGrapheInterne: () => Promise<ReadonlyArray<PageInterne> | null>;
  /** Contenu du CSV déposé ; `null` = aucun fichier déposé. */
  readonly lireCsv: () => Promise<string | null>;
  /** Liens entrants par page (Bing) ; `null` = indisponible. */
  readonly lireLiensEntrantsBing: () => Promise<ReadonlyArray<{
    readonly page: string;
    readonly liens: number;
  }> | null>;
}

export type StatutSource = "lu" | "indisponible";

export type IssueLiens =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly graphe: StatutSource;
      readonly pages: number;
      readonly orphelines: number;
      readonly inatteignables: number | null;
      readonly profondeurMax: number | null;
      readonly csv: StatutSource;
      readonly lignesCsv: number;
      readonly bing: StatutSource;
      readonly pagesBing: number;
    };

export function liensActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["LIENS_PILOTAGE_ENABLED"] === "true";
}

const PAGES_MAX = 50_000;

/** Chemin interne normalisé, ou `null` pour un lien externe / illisible. */
function cheminInterne(v: string): string | null {
  const s = v.trim();
  if (!s.startsWith("/") || s.startsWith("//")) return null;
  const sans = s.split(/[?#]/, 1)[0] ?? "";
  return sans.length > 1 ? sans.replace(/\/+$/, "") : "/";
}

export interface ResumeGraphe {
  readonly pages: number;
  readonly orphelines: number;
  /** `null` = racine absente du graphe lu : « indisponible », jamais toutes les pages comptées. */
  readonly inatteignables: number | null;
  readonly profondeurMax: number | null;
}

/**
 * Orpheline : aucune autre page ne la lie (auto-lien ignoré), racine exceptée.
 * Inatteignable : hors de portée depuis la racine (« /fr » puis « / »). Profondeur : parcours en largeur (chaque page
 * visitée une seule fois, donc les boucles ne bouclent pas).
 */
export function analyserGraphe(
  pages: ReadonlyArray<PageInterne>,
  racines: ReadonlyArray<string> = ["/fr", "/"],
): ResumeGraphe {
  const sortants = new Map<string, Set<string>>();
  for (const p of pages.slice(0, PAGES_MAX)) {
    const c = cheminInterne(p.chemin);
    if (!c) continue;
    const s = sortants.get(c) ?? new Set<string>();
    for (const l of p.liens) {
      const t = cheminInterne(l);
      if (t && t !== c) s.add(t);
    }
    sortants.set(c, s);
  }
  const entrants = new Set<string>();
  for (const s of sortants.values()) for (const t of s) entrants.add(t);

  // Racine = première candidate présente dans le graphe lu (le réel est enraciné à « /fr »).
  const racine = racines.find((r) => sortants.has(r)) ?? null;

  let orphelines = 0;
  for (const c of sortants.keys()) if (c !== racine && !entrants.has(c)) orphelines++;

  const profondeur = new Map<string, number>();
  if (racine !== null) {
    profondeur.set(racine, 0);
    let file: string[] = [racine];
    while (file.length > 0) {
      const suite: string[] = [];
      for (const c of file) {
        for (const t of sortants.get(c) ?? []) {
          if (!sortants.has(t) || profondeur.has(t)) continue;
          profondeur.set(t, (profondeur.get(c) ?? 0) + 1);
          suite.push(t);
        }
      }
      file = suite;
    }
  }
  return {
    pages: sortants.size,
    orphelines,
    inatteignables: racine === null ? null : sortants.size - profondeur.size,
    profondeurMax: racine === null ? null : Math.max(0, ...profondeur.values()),
  };
}

async function sans<T>(f: () => Promise<T | null>): Promise<T | null> {
  try {
    return await f();
  } catch {
    return null; // le message d'une erreur réseau peut porter une URL : jamais relayé
  }
}

export async function tacheLiens(deps: {
  readonly sources: SourcesLiens;
  readonly env?: Readonly<Record<string, string | undefined>>;
}): Promise<IssueLiens> {
  const env = deps.env ?? process.env;
  if (!liensActif(env)) return { issue: "saute", motif: "liens_eteint" };
  const { sources } = deps;

  const pages = await sans(sources.lireGrapheInterne);
  // Un graphe vide n'est pas une lecture : « indisponible ».
  const g = pages && pages.length > 0 ? analyserGraphe(pages) : null;

  const brut = await sans(sources.lireCsv);
  const csv = brut ? lireExportGsc(brut) : null;
  const csvLu = csv !== null && csv.ok;

  // Clé absente : « indisponible » AVANT tout appel.
  const bingPrets = Boolean(env["BING_WMT_API_KEY"]);
  const bing = bingPrets ? await sans(sources.lireLiensEntrantsBing) : null;

  return {
    issue: "fait",
    graphe: g ? "lu" : "indisponible",
    pages: g?.pages ?? 0,
    orphelines: g?.orphelines ?? 0,
    inatteignables: g?.inatteignables ?? null,
    profondeurMax: g?.profondeurMax ?? null,
    csv: csvLu ? "lu" : "indisponible",
    lignesCsv: csvLu ? csv.lignes.length : 0,
    bing: bing ? "lu" : "indisponible",
    pagesBing: bing?.length ?? 0,
  };
}
