/**
 * O8-3 : mesure de l'essai. Module PUR, lecture à l'ouverture de l'écran, aucun effet.
 *
 * Critère : part d'articles INDEXÉS à la date de mesure, avec l'intervalle de Wilson. Jamais les clics
 * (presque nuls avant). La comparaison porte sur « enrichir » seulement : un article fusionné ne peut
 * pas être indexé. Une page que Google n'a pas revue compte « pas indexée » dans les DEUX groupes.
 *
 * « Revue » : passage du robot après le geste pour un enrichi, après le départ de l'essai pour un
 * témoin. Le témoin a donc un peu plus de temps : le biais éventuel joue contre « mieux ».
 */
import { MS_JOUR } from "../actions/journal";
import { fenetrePerturbee } from "../actions/verificateur";
import type { MiseAJourGoogle } from "../donnees/mises-a-jour-google";
import { etatDePage, wilson } from "../inspection/echantillon-familles";
import { calendrierEssai, type ArticleEssai, type EssaiO8, type ResultatFige } from "./modele";

export const GROUPE_MIN = 10;
export const JOURS_SANS_INSPECTION = 7;

export type VerdictEssai =
  | "gestes_en_cours"
  | "sans_geste"
  | "en_attente"
  | "perturbe"
  | "trop_peu"
  | "trop_tot"
  | "mesure_impossible"
  | "mieux"
  | "moins_bien"
  | "pas_de_difference";

/** Une ligne d'inspection (`GscInspection`, écrite seulement quand un champ change). */
export interface EtatLu {
  readonly chemin: string;
  readonly inspecteLe: Date;
  readonly verdict: string | null;
  readonly couverture: string | null;
  readonly dernierPassageRobot: Date | null;
}
export interface EtatsEssai {
  readonly lignes: ReadonlyArray<EtatLu>;
  /** Dernière inspection écrite, toutes pages, à la date de mesure au plus tard. */
  readonly derniere: Date | null;
}

export interface GroupeMesure {
  readonly n: number;
  readonly indexes: number;
  /** Comptées « pas indexée ». */
  readonly nonRevues: number;
  /** Hors du compte : témoin modifié, enrichi remis comme avant, ou article plus en ligne. */
  readonly sortis: number;
  readonly intervalle: { readonly bas: number; readonly haut: number } | null;
}
export interface ResultatEssai {
  readonly verdict: VerdictEssai;
  readonly definitif: boolean;
  /** Figé ce jour-là : plus rien ne le change. `null` : calculé à l'instant. */
  readonly figeLe: Date | null;
  readonly mesureLe: Date | null;
  readonly definitifLe: Date | null;
  readonly enrichis: GroupeMesure;
  readonly temoins: GroupeMesure;
  readonly ecartes: number;
  readonly nonFaits: number;
  readonly fusions: {
    readonly faites: number;
    /** Google voit la redirection. */
    readonly vues: number;
    readonly arriveesIndexees: number;
  };
}

/** Ce qu'il faut garder d'un résultat définitif ; `null` s'il ne l'est pas encore. */
export function aFiger(r: ResultatEssai, maintenant: Date): ResultatFige | null {
  const { mesureLe, definitifLe, definitif, figeLe: _f, ...resultat } = r;
  if (!definitif || !mesureLe || !definitifLe) return null;
  return {
    le: maintenant.toISOString(),
    mesureLe: mesureLe.toISOString(),
    definitifLe: definitifLe.toISOString(),
    resultat,
  };
}

/**
 * Le résultat figé, tel quel. Seule exception : une mise à jour de Google ajoutée au calendrier depuis, qui
 * chevauche l'essai, le rend « perturbé ».
 */
export function lireFige(
  demarreLe: string,
  f: ResultatFige,
  misesAJour: ReadonlyArray<MiseAJourGoogle>,
): ResultatEssai {
  const r = f.resultat as unknown as Omit<
    ResultatEssai,
    "definitif" | "figeLe" | "mesureLe" | "definitifLe"
  >;
  const perturbe = fenetrePerturbee(demarreLe.slice(0, 10), f.definitifLe.slice(0, 10), misesAJour);
  return {
    ...r,
    verdict: perturbe ? "perturbe" : r.verdict,
    definitif: true,
    figeLe: new Date(f.le),
    mesureLe: new Date(f.mesureLe),
    definitifLe: new Date(f.definitifLe),
  };
}

/** Date au-delà de laquelle plus rien n'est lu. */
export function dateLecture(e: EssaiO8, maintenant: Date): Date {
  const { definitifLe } = calendrierEssai(e, maintenant);
  return definitifLe && definitifLe < maintenant ? definitifLe : maintenant;
}

export function mesurerEssai(
  e: EssaiO8,
  etats: EtatsEssai,
  /** Empreinte du corps actuel par `articleId` ; absent : plus en ligne à cette adresse. */
  hashActuels: ReadonlyMap<string, string>,
  misesAJour: ReadonlyArray<MiseAJourGoogle>,
  maintenant: Date,
): ResultatEssai {
  const cal = calendrierEssai(e, maintenant);
  const lecture = dateLecture(e, maintenant);
  const dernier = new Map<string, EtatLu>();
  for (const l of etats.lignes) {
    if (l.inspecteLe > lecture) continue;
    const vu = dernier.get(l.chemin);
    if (!vu || l.inspecteLe > vu.inspecteLe) dernier.set(l.chemin, l);
  }
  const estIndexee = (chemin: string): boolean => {
    const l = dernier.get(chemin);
    return !!l && etatDePage(l.verdict, l.couverture) === "indexee";
  };

  const compter = (
    articles: ReadonlyArray<ArticleEssai>,
    garder: (a: ArticleEssai) => boolean,
  ): GroupeMesure => {
    const gardes = articles.filter(garder);
    const revus = gardes.filter((a) => {
      const passage = dernier.get(a.chemin)?.dernierPassageRobot;
      return !!passage && passage.getTime() >= Date.parse(a.geste?.le ?? e.demarreLe);
    });
    const indexes = revus.filter((a) => estIndexee(a.chemin)).length;
    return {
      n: gardes.length,
      indexes,
      nonRevues: gardes.length - revus.length,
      sortis: articles.length - gardes.length,
      intervalle: wilson(indexes, gardes.length),
    };
  };

  const traites = e.articles.filter((a) => a.groupe === "traite");
  const enrichis = compter(
    traites.filter((a) => a.geste?.etat === "enrichi"),
    (a) => (hashActuels.get(a.articleId) ?? a.hashCorps) !== a.hashCorps,
  );
  const temoins = compter(
    e.articles.filter((a) => a.groupe === "temoin" && a.action === "enrichir"),
    (a) => hashActuels.get(a.articleId) === a.hashCorps,
  );
  const fusionnes = traites.filter((a) => a.geste?.etat === "fusionne");

  const verdict = ((): VerdictEssai => {
    if (!cal.mesureLe) return cal.enCours ? "gestes_en_cours" : "sans_geste";
    if (maintenant < cal.mesureLe) return "en_attente";
    const jour = (d: Date): string => d.toISOString().slice(0, 10);
    if (fenetrePerturbee(e.demarreLe.slice(0, 10), jour(lecture), misesAJour)) return "perturbe";
    if (enrichis.n < GROUPE_MIN || temoins.n < GROUPE_MIN) return "trop_peu";
    if (enrichis.n - enrichis.nonRevues < enrichis.n / 2) return "trop_tot";
    if (
      !etats.derniere ||
      lecture.getTime() - etats.derniere.getTime() > JOURS_SANS_INSPECTION * MS_JOUR
    )
      return "mesure_impossible";
    if (enrichis.intervalle!.bas > temoins.intervalle!.haut) return "mieux";
    if (enrichis.intervalle!.haut < temoins.intervalle!.bas) return "moins_bien";
    return "pas_de_difference";
  })();

  return {
    verdict,
    definitif: cal.definitifLe !== null && maintenant >= cal.definitifLe,
    figeLe: null,
    mesureLe: cal.mesureLe,
    definitifLe: cal.definitifLe,
    enrichis,
    temoins,
    ecartes: traites.filter((a) => a.geste?.etat === "ecarte").length,
    nonFaits: traites.filter((a) => !a.geste).length,
    fusions: {
      faites: fusionnes.length,
      vues: fusionnes.filter((a) => /redirect/i.test(dernier.get(a.chemin)?.couverture ?? ""))
        .length,
      arriveesIndexees: fusionnes.filter((a) => a.cible && estIndexee(a.cible.chemin)).length,
    },
  };
}
