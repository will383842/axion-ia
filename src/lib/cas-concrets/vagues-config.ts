/**
 * Publication des cas concrets PAR VAGUES : le fichier de configuration.
 *
 * - Liste ORDONNÉE de vagues. Chaque vague porte ses identifiants de cas (ceux du catalogue, ex. « CV-01 »).
 * - Un cas n'est public que si sa vague est `publiee: true` ET que la clé « cas-concrets » vaut « nouvelle ».
 *   Tout autre cas répond 404 et n'apparaît ni dans le hub, ni dans les listes, ni au plan du site.
 * - Publier une vague = passer son `publiee` à `true` dans une PR (les vagues se publient dans l'ordre).
 *
 * Règles vérifiées par `vagues.ts` (`verifierVagues`) et par les tests :
 *   1. NV-17 et NV-30 ne peuvent figurer que dans la DERNIÈRE vague ;
 *   2. CV-32, TR-14, AO-42 et SP-15 ne figurent dans AUCUNE vague (vérification sur source officielle en attente) ;
 *   3. un cas dont `a_verifier_droit` n'est pas vide est exclu, sauf s'il est inscrit dans `DROIT_VERIFIE` ;
 *   4. un cas ne figure que dans une vague, et il existe au catalogue ;
 *   5. une vague n'est publiée que si toutes les précédentes le sont ;
 *   6. une vague ne passe à `publiee: true` que si CHACUN de ses cas a un contenu enrichi publiable
 *      (`src/content/cas-concrets/enrichis/`, spécification GEO, chargé par `chargeur-enrichis.ts`) : sans lui,
 *      la configuration est refusée et rien n'est mis en ligne.
 */

export interface Vague {
  /** Nom court, pour les messages et la PR. */
  nom: string;
  /** `false` = proposée, pas en ligne. */
  publiee: boolean;
  /** Date de mise en ligne de la vague (AAAA-MM-JJ) : date de publication de ses pages. À poser le jour de l'allumage. */
  date: string;
  /** Identifiants des cas, dans l'ordre voulu. */
  cas: ReadonlyArray<string>;
}

/** À publier en dernier (décision du 22/12, guide v2). */
export const CAS_DERNIERE_VAGUE: ReadonlyArray<string> = ["NV-17", "NV-30"];

/** Jamais dans une vague tant que la vérification sur une source officielle n'est pas faite. */
export const CAS_EN_ATTENTE_SOURCE_OFFICIELLE: ReadonlyArray<string> = [
  "CV-32",
  "TR-14",
  "AO-42",
  "SP-15",
];

/**
 * Cas dont la remarque de droit (`a_verifier_droit`) a été levée par le pilote. VIDE : aucun n'est levé.
 * Une ligne = un identifiant, la date et ce qui a été vérifié. Sans ligne ici, le cas reste hors des vagues.
 */
export const DROIT_VERIFIE: ReadonlyArray<{ id: string; date: string; verification: string }> = [];

/**
 * Les vagues. Les 40 cas choisis au départ (aucun cas à remarque de droit, aucun mot interdit en public, pas deux cas
 * voisins, tous les gains) sont répartis selon la règle 6 :
 * - `vague-1`, publiée : le seul des 40 qui a un contenu enrichi publiable au 22/12, AA-09 ;
 * - `vague-2`, proposée : les 39 autres. À publier quand leurs fichiers seront livrés dans `enrichis/`.
 * Contenus enrichis déjà branchés hors de ces vagues : AA-14, OC-18, CV-11 (publiables) et AA-11 (retenu : son
 * texte contient « offerts », mot interdit en public). Les mettre en ligne = les inscrire dans une vague.
 */
export const VAGUES: ReadonlyArray<Vague> = [
  { nom: "vague-1", publiee: true, date: "2026-12-22", cas: ["AA-09"] },
  {
    nom: "vague-2",
    publiee: false,
    date: "2026-12-22",
    cas: [
      "IS-15",
      "MC-19",
      "OC-52",
      "G-27",
      "OR-03",
      "PI-02",
      "CV-40",
      "AO-40",
      "SA-03",
      "MV-27",
      "ME-45",
      "SP-24",
      "JC-25",
      "OC-17",
      "PI-52",
      "OR-35",
      "TR-11",
      "SP-50",
      "AO-13",
      "CV-27",
      "AA-51",
      "CV-52",
      "ME-13",
      "IS-18",
      "MC-33",
      "MV-02",
      "OR-27",
      "SP-66",
      "NV-56",
      "SP-21",
      "MC-37",
      "SA-22",
      "AO-51",
      "JC-11",
      "OC-20",
      "OR-14",
      "AA-02",
      "PI-22",
      "ME-19",
    ],
  },
];
