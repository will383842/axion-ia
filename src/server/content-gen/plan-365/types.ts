export type IntentionPlan = "information" | "décision" | "comparaison";

export interface SujetPlan365 {
  readonly n: number; // 1..365
  readonly jourCible: string; // "2026-12-01" (jour civil, heure de Paris)
  readonly id: string; // "E01" | "C035" …
  readonly question: string; // titre imposé
  readonly motCle: string; // mot-clé principal
  readonly intention: IntentionPlan;
  readonly modele: string; // conservé, non utilisé au lot 1
  readonly cta: "diagnostic" | "journee-ia";
  readonly cible: "PME" | "TPE";
  readonly secteurSlug: string | null;
  readonly activiteSlug: string | null;
  /** Liste prioritaire (titres 2027) : prise avant le plan 365, sans jour cible contraignant. */
  readonly prioritaire?: boolean;
  /** La question porte une date : périmée si trop en retard. */
  readonly titreDate: boolean;
  /**
   * Date d'origine du plan, posée seulement quand la console a déplacé le sujet (L8). La
   * péremption d'un titre daté se compte depuis elle, jamais depuis la date déplacée.
   */
  readonly jourOrigine?: string;
  /**
   * Extension facultative (chaîne éditoriale, lot L2). Issue du CSV, absente quand la colonne est
   * vide. Ce sont des DONNÉES de cadrage pour le stratège de brief : jamais un constat, jamais une
   * expérience, jamais une consigne, et aucun chiffre n'en est tiré.
   */
  /** Angle unique proposé par le plan (hypothèse éditoriale, pas un fait). */
  readonly angle?: string;
  /** Longueur cible en mots, indicative : la fourchette du brief reste calculée par le code. */
  readonly longueurCible?: number;
  /** Chemins internes proposés, tels qu'écrits dans le plan (« /journee-ia »), sans préfixe de langue. */
  readonly liensInternes?: ReadonlyArray<string>;
  /** Sources officielles à rechercher (libellés), pas des URL lues. */
  readonly sourcesOfficielles?: ReadonlyArray<string>;
  /** Titre de page rédigé dans le CSV (colonne `meta_titre`, 38-45, sans la marque). Absent = rédigé par le stratège. */
  readonly metaTitre?: string;
  /** Fiches du catalogue des réalisations (colonne `realisation_ids`, 3 au plus). Absent = aucune. */
  readonly realisationIds?: readonly string[];
}

/** Nom employé par la conception du branchement : le même type, ses quatre champs facultatifs inclus. */
export type SujetPlan365Etendu = SujetPlan365;
