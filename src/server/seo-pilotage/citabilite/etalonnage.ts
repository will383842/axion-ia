/**
 * P-ia-10 · Étalonnage du score de citabilité contre les citations observées.
 *
 * Question posée : chacun des 11 critères de la grille P12 sépare-t-il les pages CITÉES (panel
 * d'IA, exports « IA générative » Google et Bing) des pages non citées ? Sinon, on optimise un
 * indicateur maison sans effet. La grille n'est JAMAIS modifiée ici : le module rend un verdict
 * par critère ; le retrait d'un critère reste une décision de Will.
 *
 * Module PUR (aucune lecture, aucune écriture) : la tâche lui passe les notes et les chemins cités.
 * Corrélation point-bisériale d'un critère binaire (rempli ou non) avec « citée » : coefficient phi,
 * intervalle à 95 % par transformation de Fisher. Moins de 30 pages citées : « indéterminé », jamais
 * un verdict. Une absence de donnée n'est jamais un zéro.
 */
import { POINTS, type IdCritere } from "./score";

/** Sous ce nombre de pages citées, aucun verdict. */
export const CITEES_MIN = 30;
/** Nombre de mois consécutifs « sans effet » avant de proposer le retrait d'un critère. */
export const MOIS_SANS_EFFET = 3;
const Z95 = 1.96;

export type VerdictCritere = "indetermine" | "sans_effet" | "effet";

export interface PageEtalonnee {
  readonly chemin: string;
  /** Identifiants des critères remplis par la page. */
  readonly criteresOk: readonly string[];
}

export interface ResultatEtalonnageCritere {
  readonly critere: IdCritere;
  readonly verdict: VerdictCritere;
  /** Coefficient point-bisérial (phi) ; `null` si indéfini (critère constant). */
  readonly r: number | null;
  readonly bas: number | null;
  readonly haut: number | null;
}

export interface BlocEtalonnage {
  /** Mois du calcul, `AAAA-MM`. */
  readonly mois: string;
  /** Pages notées. */
  readonly n: number;
  /** Pages notées et citées. */
  readonly nCitees: number;
  readonly criteres: readonly ResultatEtalonnageCritere[];
  /** Verdicts des mois précédents par critère, du plus ancien au plus récent (3 gardés). */
  readonly historique: Readonly<Record<string, readonly VerdictCritere[]>>;
  /** Critères « sans effet » depuis {@link MOIS_SANS_EFFET} mois : à proposer au retrait. */
  readonly proposesAuRetrait: readonly IdCritere[];
}

/** Normalise une URL ou un chemin en chemin sans requête, ni ancre, ni barre finale. */
export function cheminDeCitation(brut: string): string | null {
  let chemin: string;
  try {
    chemin = new URL(brut, "https://axion-ia.com").pathname;
  } catch {
    return null;
  }
  chemin = chemin.length > 1 ? chemin.replace(/\/+$/, "") : chemin;
  return chemin.startsWith("/") ? chemin : null;
}

/** Coefficient phi (corrélation point-bisériale de deux binaires) ; `null` si une marge est vide. */
export function phi(a: number, b: number, c: number, d: number): number | null {
  // a = critère ok & citée, b = ok & non citée, c = non ok & citée, d = non ok & non citée.
  const num = a * d - b * c;
  const den = Math.sqrt((a + b) * (c + d) * (a + c) * (b + d));
  if (!(den > 0)) return null;
  return num / den;
}

/** Intervalle à 95 % (Fisher) ; `null` si n ≤ 3 ou r hors de ]−1 ; 1[. */
export function intervalle(r: number | null, n: number): { bas: number; haut: number } | null {
  if (r === null || !Number.isFinite(r) || n <= 3) return null;
  const borne = Math.min(Math.max(r, -0.999999), 0.999999);
  const z = Math.atanh(borne);
  const se = 1 / Math.sqrt(n - 3);
  return { bas: Math.tanh(z - Z95 * se), haut: Math.tanh(z + Z95 * se) };
}

export function verdictDe(
  r: number | null,
  ic: { bas: number; haut: number } | null,
  nCitees: number,
): VerdictCritere {
  if (nCitees < CITEES_MIN || r === null || ic === null) return "indetermine";
  return ic.bas > 0 || ic.haut < 0 ? "effet" : "sans_effet";
}

export function calculerEtalonnage(
  pages: ReadonlyArray<PageEtalonnee>,
  chemins: ReadonlySet<string>,
  mois: string,
  precedent: BlocEtalonnage | null = null,
): BlocEtalonnage {
  const n = pages.length;
  const citee = (p: PageEtalonnee) => chemins.has(p.chemin);
  const nCitees = pages.filter(citee).length;
  const ids = Object.keys(POINTS) as IdCritere[];

  const criteres: ResultatEtalonnageCritere[] = ids.map((id) => {
    let a = 0;
    let b = 0;
    let c = 0;
    let d = 0;
    for (const p of pages) {
      const ok = p.criteresOk.includes(id);
      if (citee(p)) {
        if (ok) a++;
        else c++;
      } else if (ok) b++;
      else d++;
    }
    const r = phi(a, b, c, d);
    const ic = intervalle(r, n);
    return {
      critere: id,
      verdict: verdictDe(r, ic, nCitees),
      r: r === null ? null : Math.round(r * 1000) / 1000,
      bas: ic ? Math.round(ic.bas * 1000) / 1000 : null,
      haut: ic ? Math.round(ic.haut * 1000) / 1000 : null,
    };
  });

  // Un mois recalculé écrase le précédent du même mois ; les mois plus anciens sont gardés.
  const base = precedent && precedent.mois !== mois ? precedent : null;
  const ancien = precedent && precedent.mois === mois ? precedent.historique : null;
  const historique: Record<string, VerdictCritere[]> = {};
  const proposes: IdCritere[] = [];
  for (const r of criteres) {
    const avant = base
      ? [
          ...(base.historique[r.critere] ?? []),
          base.criteres.find((x) => x.critere === r.critere)?.verdict,
        ].filter((v): v is VerdictCritere => v !== undefined)
      : [...(ancien?.[r.critere] ?? [])];
    const suite = [...avant, r.verdict].slice(-MOIS_SANS_EFFET);
    historique[r.critere] = avant.slice(-(MOIS_SANS_EFFET - 1));
    if (suite.length === MOIS_SANS_EFFET && suite.every((v) => v === "sans_effet")) {
      proposes.push(r.critere);
    }
  }
  return { mois, n, nCitees, criteres, historique, proposesAuRetrait: proposes };
}

/** Phrase du rapport mensuel : critères sans effet, ou « indéterminé (n < 30) ». */
export function phraseRapport(b: BlocEtalonnage | null): string {
  if (!b) return "étalonnage de la citabilité : pas encore calculé";
  if (b.nCitees < CITEES_MIN) return `indéterminé (n < ${CITEES_MIN}, ${b.nCitees} pages citées)`;
  if (b.proposesAuRetrait.length === 0) return "aucun critère sans effet sur 3 mois";
  return `critère sans effet : ${b.proposesAuRetrait.join(", ")}`;
}
