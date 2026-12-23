/**
 * Étalonnage du score de citabilité contre les citations observées par le panel (module PUR).
 *
 * Pour chaque critère : corrélation point-bisériale (critère rempli oui/non × page citée oui/non)
 * avec son intervalle à 95 %. Rien n'est retiré de la grille : un critère « sans effet » est
 * seulement signalé, la décision reste humaine. Échantillon trop petit : aucune conclusion.
 */
import { HOTE_SITE, POINTS, type IdCritere } from "./score";

/** Minimum de pages citées (et de pages non citées) avant toute conclusion. */
export const N_MIN_PAGES = 30;
/** Fenêtre des réponses du panel prises en compte. */
export const FENETRE_JOURS = 90;

export type VerdictCritere = "effet" | "sans_effet" | "effet_negatif" | "indetermine";

export interface EtalonnageCritere {
  readonly id: IdCritere;
  /** `null` : tous ou aucun des pages le remplissent, rien à comparer. */
  readonly r: number | null;
  readonly bas: number | null;
  readonly haut: number | null;
  readonly verdict: VerdictCritere;
}

export interface Etalonnage {
  readonly etat: "insuffisant" | "calcule";
  readonly pages: number;
  readonly pagesCitees: number;
  readonly criteres: readonly EtalonnageCritere[];
}

export interface PageEtalonnee {
  readonly chemin: string;
  /** Critères remplis ; absent sur les notes antérieures à l'étalonnage (page ignorée). */
  readonly criteres?: readonly string[];
}

function normaliserChemin(chemin: string): string {
  return (chemin.replace(/\/+$/, "") || "/").toLowerCase();
}

function cheminsCites(urls: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const brute of urls) {
    try {
      const u = new URL(brute);
      const hote = u.hostname.toLowerCase().replace(/\.$/, "");
      if (hote !== HOTE_SITE && !hote.endsWith(`.${HOTE_SITE}`)) continue;
      out.add(normaliserChemin(u.pathname));
    } catch {
      /* URL illisible : ignorée */
    }
  }
  return out;
}

function correler(id: IdCritere, x: readonly boolean[], y: readonly boolean[]): EtalonnageCritere {
  const n = x.length;
  const nx = x.filter(Boolean).length;
  const ny = y.filter(Boolean).length;
  if (nx === 0 || nx === n) return { id, r: null, bas: null, haut: null, verdict: "indetermine" };
  const nxy = x.filter((v, i) => v && y[i]).length;
  const brut = (n * nxy - nx * ny) / Math.sqrt(nx * (n - nx) * ny * (n - ny));
  const r = Math.max(-1, Math.min(1, brut));
  // Intervalle par la transformation de Fisher.
  const z = Math.atanh(Math.max(-0.999999, Math.min(0.999999, r)));
  const marge = 1.96 / Math.sqrt(n - 3);
  const bas = Math.tanh(z - marge);
  const haut = Math.tanh(z + marge);
  const verdict = bas > 0 ? "effet" : haut < 0 ? "effet_negatif" : "sans_effet";
  return { id, r, bas, haut, verdict };
}

export function etalonner(
  pages: readonly PageEtalonnee[],
  urlsCitees: readonly string[],
): Etalonnage {
  const cites = cheminsCites(urlsCitees);
  const utiles = pages.filter((p) => p.criteres !== undefined);
  const y = utiles.map((p) => cites.has(normaliserChemin(p.chemin)));
  const pagesCitees = y.filter(Boolean).length;
  const base = { pages: utiles.length, pagesCitees };
  if (pagesCitees < N_MIN_PAGES || utiles.length - pagesCitees < N_MIN_PAGES) {
    return { ...base, etat: "insuffisant", criteres: [] };
  }
  const criteres = (Object.keys(POINTS) as IdCritere[]).map((id) =>
    correler(
      id,
      utiles.map((p) => p.criteres!.includes(id)),
      y,
    ),
  );
  return { ...base, etat: "calcule", criteres };
}
