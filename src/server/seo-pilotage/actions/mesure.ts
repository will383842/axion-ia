/**
 * Mesure d'effet d'une modification (P15). Module PUR : aucune lecture, aucune écriture.
 *
 * - Groupe témoin : tirage déterministe par hachage de l'identifiant (jamais modifié).
 * - Différence de différences : clics(après) ÷ clics(avant) de la page, rapporté à la médiane du
 *   même rapport sur les pages témoins (neutralise saisonnalité et mises à jour de Google).
 * - Verdict « dégradation confirmée » seulement si DEUX relevés consécutifs (J+21 puis J+28)
 *   le montrent ; sous 300 impressions avant, le verdict est « non concluant ».
 * - Vocabulaire : « neutre », « amélioration » et « dégradation unique » sont des verdicts de
 *   conservation (la modification est gardée, comme le « sinon : non concluant » du PLAN § 5.3) ;
 *   seule « dégradation confirmée » peut déclencher un retour arrière, et jamais sans `retour_auto`.
 * - Toute donnée invalide (NaN, négatif, témoins < 3) rend « non concluant », jamais un verdict.
 * - Le retour arrière automatique n'a lieu que si `retour_auto=true` (éteint par défaut).
 */
import { createHash } from "node:crypto";
import { positionMoyenne } from "../donnees/agregats";

export const PART_TEMOIN_DEFAUT = 0.2;
export const IMPRESSIONS_MIN = 300;
/** Une médiane sur une ou deux pages est trop fragile : en dessous, « non concluant ». */
export const TEMOINS_MIN = 3;
export const SEUIL_RAPPORT_DEGRADATION = 0.7;
export const CLICS_PERDUS_MIN = 20;
export const POSITION_DEGRADEE_MIN = 2;
export const SEUIL_RAPPORT_AMELIORATION = 1.2;

export type Groupe = "traite" | "temoin";
export type Verdict =
  "non_concluant" | "neutre" | "amelioration" | "degradation_unique" | "degradation_confirmee";

/** Cumul d'une fenêtre ([J−31, J−3] ou [J+3, J+31]). */
export interface Fenetre {
  readonly clics: number;
  readonly impressions: number;
  readonly positionSum: number;
}

/** Une page témoin : ses deux fenêtres. */
export interface PageTemoin {
  readonly avant: Fenetre;
  readonly apres: Fenetre;
}

/** Un relevé (J+21 ou J+28) : la page traitée et ses témoins. */
export interface Releve {
  readonly avant: Fenetre;
  readonly apres: Fenetre;
  readonly temoins: ReadonlyArray<PageTemoin>;
}

/** Tirage déterministe : même identifiant, même part, même groupe, à chaque appel. */
export function tirerGroupe(id: string, partTemoin: number = PART_TEMOIN_DEFAUT): Groupe {
  const part = Number.isFinite(partTemoin)
    ? Math.min(Math.max(partTemoin, 0), 1)
    : PART_TEMOIN_DEFAUT;
  const h = createHash("sha256").update(id).digest();
  const u = h.readUInt32BE(0) / 2 ** 32;
  return u < part ? "temoin" : "traite";
}

export function mediane(valeurs: ReadonlyArray<number>): number | null {
  const v = valeurs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 === 1 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

/** Rapport de clics après/avant ; `null` sans clic avant (rapport indéfini). */
export function rapportClics(avant: Fenetre, apres: Fenetre): number | null {
  const valide = (n: number) => Number.isFinite(n) && n >= 0;
  if (!valide(avant.clics) || !valide(apres.clics)) return null; // donnée corrompue : indéfini
  return avant.clics > 0 ? apres.clics / avant.clics : null;
}

export interface Effet {
  /** Rapport de la page ÷ médiane du rapport des témoins. `null` si indéfini. */
  readonly rapport: number | null;
  /** Clics perdus par rapport à ce que le témoin laissait attendre. */
  readonly clicsPerdus: number | null;
  /** Positions perdues (positif = dégradation). `null` si une position manque. */
  readonly positionsPerdues: number | null;
  readonly temoinsUtilises: number;
}

export function calculerEffet(r: Releve): Effet {
  const rapportsTemoins = r.temoins
    .map((t) => rapportClics(t.avant, t.apres))
    .filter((x): x is number => x !== null && Number.isFinite(x));
  const med = mediane(rapportsTemoins);
  const rapportPage = rapportClics(r.avant, r.apres);
  const rapport = rapportPage !== null && med !== null && med > 0 ? rapportPage / med : null;
  const clicsPerdus = med !== null ? r.avant.clics * med - r.apres.clics : null;
  const pAvant = positionMoyenne(r.avant.positionSum, r.avant.impressions);
  const pApres = positionMoyenne(r.apres.positionSum, r.apres.impressions);
  return {
    rapport,
    clicsPerdus,
    positionsPerdues: pAvant !== null && pApres !== null ? pApres - pAvant : null,
    temoinsUtilises: rapportsTemoins.length,
  };
}

function degrade(e: Effet): boolean {
  return (
    e.rapport !== null &&
    e.rapport <= SEUIL_RAPPORT_DEGRADATION &&
    e.clicsPerdus !== null &&
    e.clicsPerdus >= CLICS_PERDUS_MIN &&
    e.positionsPerdues !== null &&
    e.positionsPerdues >= POSITION_DEGRADEE_MIN
  );
}

/**
 * Verdict à partir des relevés consécutifs, du plus ancien au plus récent (J+21, J+28).
 * Sans deux relevés, jamais de « confirmée ». Sans témoin utilisable ou sous 300 impressions
 * avant : « non concluant ».
 */
export function verdict(releves: ReadonlyArray<Releve>): Verdict {
  const dernier = releves[releves.length - 1];
  if (!dernier) return "non_concluant";
  // `!(x >= seuil)` : un NaN ne passe jamais le plancher d'impressions.
  if (releves.some((r) => !(r.avant.impressions >= IMPRESSIONS_MIN))) return "non_concluant";
  const effets = releves.map(calculerEffet);
  if (effets.some((e) => e.rapport === null || !Number.isFinite(e.rapport))) {
    return "non_concluant";
  }
  if (effets.some((e) => e.temoinsUtilises < TEMOINS_MIN)) return "non_concluant";
  const deux = effets.slice(-2);
  if (deux.length === 2 && deux.every(degrade)) return "degradation_confirmee";
  const e = effets[effets.length - 1]!;
  if (degrade(e)) return "degradation_unique";
  if (e.rapport !== null && e.rapport >= SEUIL_RAPPORT_AMELIORATION) return "amelioration";
  return "neutre";
}

/** Retour arrière automatique : jamais sans `retour_auto=true`, jamais sans dégradation confirmée. */
export function retourAutomatique(v: Verdict, retourAuto: boolean): boolean {
  return retourAuto === true && v === "degradation_confirmee";
}
