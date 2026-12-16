/**
 * DONNÉES VERSIONNÉES des objectifs chiffrés du pilotage SEO (fiche G14, 2026-12-08).
 *
 * Ce fichier est la SEULE place où une cible est écrite. Aucune table, aucune migration : pour
 * changer une cible, on modifie ce fichier (revue + fusion). Les valeurs de départ ne sont PAS
 * recopiées ici : elles sont relues en base à la date de départ (`departLe`), par la même source
 * unique que l'écran. Une cible « relative » vaut donc « la valeur mesurée au départ × facteur » ;
 * une cible « delta » vaut « la valeur de départ + delta ».
 *
 * Trajectoire : ligne droite de la valeur de départ (à `departLe`) vers la cible (à `echeanceLe`).
 * Vert = au moins sur cette ligne ; orange = en dessous (progresse trop lentement) ; rouge = recule.
 */

export type CleObjectif =
  | "indexation"
  | "clics"
  | "position"
  | "affichages"
  | "citations-ia"
  | "prospects"
  | "resultats-enrichis"
  | "bing-clics";

export type UniteObjectif = "pourcent" | "nombre" | "position";

export type CibleObjectif =
  | { readonly mode: "absolue"; readonly valeur: number }
  | { readonly mode: "relative"; readonly facteur: number }
  | { readonly mode: "delta"; readonly delta: number };

export interface DefinitionObjectif {
  readonly cle: CleObjectif;
  readonly titre: string;
  readonly unite: UniteObjectif;
  /** `haut` : plus c'est grand, mieux c'est ; `bas` : l'inverse (position moyenne). */
  readonly meilleur: "haut" | "bas";
  readonly cible: CibleObjectif;
  /** Jour (AAAA-MM-JJ) où la trajectoire part ; la valeur de départ est relue à cette date. */
  readonly departLe: string;
  /** Jour (AAAA-MM-JJ) où la cible doit être atteinte. */
  readonly echeanceLe: string;
  /**
   * En dessous de cet écart sur 28 jours, « ça stagne » : relatif (0,03 = 3 %) pour un nombre,
   * absolu (points, places) pour un pourcentage ou une position.
   */
  readonly tolerance: number;
  /** Onglet de la console où voir le détail. */
  readonly onglet: string;
  /** Phrase courte : ce que mesure l'objectif (affichée sous le titre). */
  readonly explication: string;
}

/** Jour de départ commun des trajectoires (valeurs de départ relues à cette date). */
export const DEPART = "2026-12-08";
/** Échéance commune : 90 jours après le départ. */
export const ECHEANCE_90_JOURS = "2027-03-08";

/** Une case de moins de ce nombre n'est jamais montrée (aucune donnée sur une personne). */
export const SEUIL_CASE_MINIMUM = 3;

export const OBJECTIFS: ReadonlyArray<DefinitionObjectif> = [
  {
    cle: "indexation",
    titre: "Pages indexables réellement indexées",
    unite: "pourcent",
    meilleur: "haut",
    // 90 % des pages indexables dans l'index de Google : seuil d'un site sain, sans exiger 100 %
    // (une page neuve met des semaines à entrer). Cible ABSOLUE : elle ne dépend d'aucun départ.
    cible: { mode: "absolue", valeur: 90 },
    departLe: DEPART,
    echeanceLe: ECHEANCE_90_JOURS,
    tolerance: 0.5,
    onglet: "google",
    explication:
      "Part des pages inspectées par Google (échantillon du relevé des motifs, hors exclusions voulues) qui sont réellement indexées.",
  },
  {
    cle: "clics",
    titre: "Clics Google sur 28 jours",
    unite: "nombre",
    meilleur: "haut",
    // +30 % de clics en 90 jours : ambitieux mais tenable avec les pistes déjà classées (G5).
    cible: { mode: "relative", facteur: 1.3 },
    departLe: DEPART,
    echeanceLe: ECHEANCE_90_JOURS,
    tolerance: 0.03,
    onglet: "google",
    explication: "Visites venues de la recherche Google (type web), sur les 28 derniers jours lus.",
  },
  {
    cle: "position",
    titre: "Position moyenne dans Google",
    unite: "position",
    meilleur: "bas",
    // Gagner une place en moyenne en 90 jours (une place = passer devant un concurrent partout).
    cible: { mode: "delta", delta: -1 },
    departLe: DEPART,
    echeanceLe: ECHEANCE_90_JOURS,
    tolerance: 0.2,
    onglet: "google",
    explication:
      "Position moyenne pondérée par les affichages ; plus le chiffre est bas, mieux c'est.",
  },
  {
    cle: "affichages",
    titre: "Affichages Google sur 28 jours",
    unite: "nombre",
    meilleur: "haut",
    // +30 % d'affichages : la visibilité doit grossir au moins aussi vite que les clics.
    cible: { mode: "relative", facteur: 1.3 },
    departLe: DEPART,
    echeanceLe: ECHEANCE_90_JOURS,
    tolerance: 0.03,
    onglet: "google",
    explication: "Nombre de fois où une page du site est apparue dans les résultats Google.",
  },
  {
    cle: "citations-ia",
    titre: "Citations d'Axion-IA.com par les IA",
    unite: "pourcent",
    meilleur: "haut",
    // +5 points de présence dans les réponses du panel GEO (la part, pas le nombre : le panel
    // peut changer de taille d'une semaine à l'autre).
    cible: { mode: "delta", delta: 5 },
    departLe: DEPART,
    echeanceLe: ECHEANCE_90_JOURS,
    tolerance: 1,
    onglet: "ia-bing",
    explication:
      "Part des réponses du panel de questions où une IA cite Axion-IA.com (relevé du panel GEO).",
  },
  {
    cle: "prospects",
    titre: "Prospects venus de la recherche sur 28 jours",
    unite: "nombre",
    meilleur: "haut",
    // +30 % de rendez-vous attribués à Google ou Bing. Chiffre agrégé : sous 3, jamais montré.
    cible: { mode: "relative", facteur: 1.3 },
    departLe: DEPART,
    echeanceLe: ECHEANCE_90_JOURS,
    tolerance: 0.1,
    onglet: "prospects",
    explication:
      "Rendez-vous pris par des personnes arrivées depuis Google ou Bing (nombre agrégé, jamais une liste).",
  },
  {
    cle: "resultats-enrichis",
    titre: "Résultats enrichis en baisse inexpliquée",
    unite: "nombre",
    meilleur: "bas",
    // Aucun type de résultat enrichi ne perd plus de 20 % de clics sans qu'une mise à jour de
    // Google ne l'explique : la cible est 0 type en baisse (cible ABSOLUE, aucun départ requis).
    cible: { mode: "absolue", valeur: 0 },
    departLe: DEPART,
    echeanceLe: ECHEANCE_90_JOURS,
    tolerance: 0.5,
    onglet: "google",
    explication:
      "Nombre de types de résultats enrichis (par type d'apparence) dont les clics baissent de plus de 20 % sans mise à jour de Google à cette date.",
  },
  {
    cle: "bing-clics",
    titre: "Bing : clics sur 28 jours",
    unite: "nombre",
    meilleur: "haut",
    // +30 % de clics Bing, comme Google.
    cible: { mode: "relative", facteur: 1.3 },
    departLe: DEPART,
    echeanceLe: ECHEANCE_90_JOURS,
    tolerance: 0.03,
    onglet: "ia-bing",
    explication:
      "Visites venues de la recherche Bing (relevé hebdomadaire), sur les 28 derniers jours lus.",
  },
];
