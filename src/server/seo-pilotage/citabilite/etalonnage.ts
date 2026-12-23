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

/** Nombre de mois de suite « sans effet » avant de proposer le retrait d'un critère. */
export const MOIS_SANS_EFFET = 3;

export interface VerdictMois {
  /** `AAAA-MM`. */
  readonly mois: string;
  readonly verdict: VerdictCritere;
}

export interface Etalonnage {
  readonly etat: "insuffisant" | "calcule";
  readonly pages: number;
  readonly pagesCitees: number;
  readonly criteres: readonly EtalonnageCritere[];
  /** Verdicts mensuels par critère, du plus ancien au plus récent (3 gardés). */
  readonly historique?: Readonly<Record<string, readonly VerdictMois[]>>;
  /** Critères « sans effet » 3 mois de suite : à proposer au retrait, jamais retirés ici. */
  readonly proposesAuRetrait?: readonly IdCritere[];
  /** Phrase toute faite pour le rapport mensuel. */
  readonly phraseRapport?: string;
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

const rangDuMois = (m: string): number => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));

function aProposer(h: readonly VerdictMois[]): boolean {
  const d = h.slice(-MOIS_SANS_EFFET);
  return (
    d.length === MOIS_SANS_EFFET &&
    d.every(
      (v, i) =>
        v.verdict === "sans_effet" &&
        (i === 0 || rangDuMois(v.mois) - rangDuMois(d[i - 1]!.mois) === 1),
    )
  );
}

/** Phrase du rapport mensuel (critères proposés au retrait, ou pourquoi il n'y a pas de conclusion). */
export function phraseRapport(e: Etalonnage): string {
  if (e.etat === "insuffisant") {
    return `Étalonnage de la citabilité : indéterminé (moins de ${N_MIN_PAGES} pages citées ou non citées ; ${e.pagesCitees} citée(s) sur ${e.pages}).`;
  }
  const p = e.proposesAuRetrait ?? [];
  const recul = Math.max(0, ...Object.values(e.historique ?? {}).map((h) => h.length));
  if (p.length === 0 && recul < MOIS_SANS_EFFET) {
    return "Étalonnage de la citabilité : pas encore 3 mois de recul, aucune conclusion sur les critères sans effet.";
  }
  return p.length === 0
    ? "Étalonnage de la citabilité : aucun critère sans effet sur 3 mois."
    : `Étalonnage de la citabilité : sans effet depuis 3 mois : ${p.join(", ")} (retrait proposé, décision de Will).`;
}

/**
 * Ajoute le mois courant à l'historique du bloc précédent. Le même mois recalculé remplace son verdict ;
 * un calcul sans données n'écrit rien dans l'historique (il n'efface jamais).
 */
export function historiser(
  courant: Etalonnage,
  precedent: Etalonnage | undefined,
  mois: string,
): Etalonnage {
  const historique: Record<string, readonly VerdictMois[]> = {};
  for (const [id, h] of Object.entries(precedent?.historique ?? {})) {
    if (Array.isArray(h)) historique[id] = h;
  }
  for (const c of courant.criteres) {
    historique[c.id] = [
      ...(historique[c.id] ?? []).filter((v) => v.mois !== mois),
      { mois, verdict: c.verdict },
    ].slice(-MOIS_SANS_EFFET);
  }
  const proposesAuRetrait = (Object.keys(POINTS) as IdCritere[]).filter((id) =>
    aProposer(historique[id] ?? []),
  );
  const bloc = { ...courant, historique, proposesAuRetrait };
  return { ...bloc, phraseRapport: phraseRapport(bloc) };
}
