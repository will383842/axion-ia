/**
 * Porte qualité : types (squelette pur, Q2).
 * Conception : docs/pilotage-seo-geo/CONCEPTION-PORTE-QUALITE.md (§ 3, § 4, § 5).
 * Aucune E/S ici : les accès externes arrivent déjà résolus, dans le contexte,
 * sous la forme `Source<T>`.
 */

import type { ReglagesPorte } from "./reglages";

/** Une source externe déjà interrogée par l'appelant. `null` n'est pas 0 : voir § 3, règle 2. */
export type Source<T> =
  | { readonly etat: "ok"; readonly valeur: T }
  | { readonly etat: "indisponible"; readonly raison: string };

export type EtatLien = "sain" | "mort" | "non_indexable";

export type FamilleCritere =
  | "doctrine"
  | "faits"
  | "structure"
  | "completude"
  | "maillage"
  | "metadonnees"
  | "unicite"
  | "intention"
  | "apport";

/** Classement unique des bloquants (§ 5). */
export type ClasseBloquant = "dur" | "corrigeable" | "derogeable";

export type StatutCritere = "ok" | "echec" | "non_evalue";

export interface AuteurPorte {
  readonly nom: string;
  readonly type: "Organization" | "Person";
  /** `true` seulement si c'est une personne réelle (ou l'organisation elle-même). */
  readonly reel: boolean;
  /** Fiche publique de l'auteur affiché ; exigée pour une personne. */
  readonly url?: string;
}

export interface ContenuPorte {
  /** ContentGenJob.contentType (ex. "blog_article", "blog_from_rss"). */
  readonly contentType: string;
  readonly titre: string;
  /**
   * Gabarit éditorial quand l'appelant le connaît (« faq », « guide », « selection », « chiffres »,
   * « actualite »…). Absent : les notes GEO le déduisent du type de contenu. Sert aux seules notes GEO.
   */
  readonly gabarit?: string | undefined;
  /** Mot-clé fourni par le générateur (`primaryKeyword`) ; absent quand il n'en a pas. */
  readonly motCle?: string | undefined;
  readonly metaDescription: string | null;
  /**
   * HTML du corps tel que le générateur le produit (et tel que la base le stocke). Il ne porte
   * pas le H1 : le gabarit de la page le rend à partir du titre (voir `enTetePage`). Le chemin
   * « mise à jour » y pose lui-même un H1 de contrôle (`corpsAvecH1`) et n'a pas d'`enTetePage`. Les mots,
   * les H2, les sources et les liens se comptent sur ce corps seul.
   */
  readonly corpsHtml: string;
  /**
   * Ce que le gabarit de la page blog rend AVANT le corps : le titre en H1, le chapô, puis la
   * réponse directe (voir `enTeteDePage`) ; une actualité n'a que le H1. Absent = le contenu n'a pas de gabarit connu (le corps est alors la page).
   * Seuls B11a, B11b et B11c lisent la page rendue (`pageRendue`).
   */
  readonly enTetePage?: string | undefined;
  readonly directAnswer: string | null;
  /**
   * B07 : apports vérifiés conservés dans la sortie du job quand les marqueurs ont été retirés du
   * HTML publié. Ils ne comptent que si le corps les contient réellement (texte et liens).
   */
  readonly apportsConserves?:
    ReadonlyArray<{ readonly type: "A" | "B" | "C" | "D"; readonly html: string }> | undefined;
  readonly keyTakeaway: string | null;
  /**
   * Chaîne éditoriale : nombre de sources du dossier quand il est sous l'objectif. Sous le minimum de
   * sources externes, B11 le note sans retenir (peu de sources n'arrête pas un article).
   */
  readonly sourcesDossier?: number | undefined;
  /**
   * `true` quand un humain approuve (ou a approuvé) ce texte : B03 retrouve alors les exemples
   * étiquetés gardés dans `apportsConserves`. Jamais posé pour une publication automatique.
   */
  readonly relectureHumaine?: boolean | undefined;
  /** Autres champs à passer à la doctrine (alt, JSON-LD, FAQ…), nom du champ → texte. */
  readonly champsSupplementaires: Readonly<Record<string, string | undefined>>;
  /**
   * `true` pour la mise à jour d'un article déjà publié : son titre et sa méta-description ne sont
   * pas réécrits par cette passe, donc B11 ne les juge pas (un défaut ancien ne bloque pas la mise à jour).
   */
  readonly miseAJour?: boolean | undefined;
  readonly auteur: AuteurPorte | null;
  /** Date ISO (AAAA-MM-JJ ou datetime). */
  readonly datePublished: string | null;
  readonly dateModified: string | null;
}

export interface PenalitesNote {
  readonly avertissements?: number;
  readonly preuves?: number;
  readonly proximite?: number;
  readonly intention?: number;
}

/** Un contenu proche du brouillon (B06). `cosinus` vient de l'embedding du brouillon, calculé AVANT publication. */
export interface VoisinSemantique {
  readonly id: string;
  /** Table ou index d'origine : article, page statique, service, offre, journée IA, ville, FAQ… */
  readonly type: string;
  readonly url: string | null;
  /** `publie` ou `en_file` (deux brouillons du même jour ne doivent pas se doublonner, § 7.2). */
  readonly etat: "publie" | "en_file";
  readonly cosinus: number;
}

/** Ligne du registre des intentions (§ 7.1) telle que la porte la lit. */
export interface IntentionRegistre {
  readonly requeteNormalisee: string;
  /** `libre` | `reservee` | `couverte` | `a_fusionner` (texte libre en base : autre valeur = non évalué). */
  readonly etat: string;
  readonly pageProprietaire: string | null;
  /** `true` si la réservation a été faite pour CE contenu (la tâche en cours la détient). */
  readonly reserveePourCeContenu: boolean;
}

export interface ContextePorte {
  readonly reglages: ReglagesPorte;
  /** Horloge injectée (la porte ne lit jamais l'heure elle-même). */
  readonly maintenant: Date;
  /** `OF_PUBLIC_DISCLOSURE_ENABLED === "true"`. */
  readonly financementPublicAutorise: boolean;
  /** Hôtes qui comptent comme « interne » dans une URL absolue. */
  readonly hotesInternes: ReadonlyArray<string>;
  /** Santé des liens internes (chemin normalisé → état). */
  readonly etatLiens: Source<Readonly<Record<string, EtatLien>>>;
  /** Page « propriétaire » du thème : `ok` + `null` = le thème n'en a pas ; `indisponible` = non évalué. */
  readonly pageProprietaire: Source<string | null>;
  /** Corps actuellement publié (`null` = jamais publié). */
  readonly corpsDejaPublie: Source<string | null>;
  /**
   * B06 : voisins les plus proches du brouillon (publiés ET en file). Absent = non évalué
   * (échec fermé). `ok` + liste vide = corpus vide, rien à doubler.
   */
  readonly voisinsSemantiques?: Source<ReadonlyArray<VoisinSemantique>> | undefined;
  /**
   * B05 : l'intention du contenu au registre. `ok` + `null` = absente du registre ;
   * champ absent ou `indisponible` = non évalué (échec fermé).
   */
  readonly intention?: Source<IntentionRegistre | null> | undefined;
  /** B05 : `true` si le contenu est la MISE À JOUR de la page propriétaire de l'intention (§ 7.1). */
  readonly miseAJourDeLaPageProprietaire?: boolean | undefined;
  /** B07 type D : `true` seulement s'il existe une donnée propre à Axion-IA réelle et agrégée. */
  readonly donneeProprePresente?: boolean | undefined;
  /** Pénalités de la note issues de critères pas encore branchés (Q3 et suivants). */
  readonly penalites: PenalitesNote;
}

export interface ResultatBrut {
  readonly statut: StatutCritere;
  /** Phrase en français simple, `null` quand tout va bien. */
  readonly raison: string | null;
  /** Extraits ou valeurs mesurées. */
  readonly preuves: ReadonlyArray<string>;
}

export interface ResultatCritere extends ResultatBrut {
  readonly id: string;
  readonly classe: ClasseBloquant;
}

export interface Critere {
  /** Identifiant stable (B01…, B11a : sous-règle de structure de B11). */
  readonly id: string;
  readonly libelle: string;
  readonly famille: FamilleCritere;
  readonly gravite: "bloquant";
  readonly classe: ClasseBloquant;
  /** Dérogation humaine permise (vrai seulement pour la classe « dérogeable »). */
  readonly derogation: boolean;
  /** Seuil de départ, en français, pour l'écran de console. */
  readonly seuil: (reglages: ReglagesPorte) => string;
  readonly evaluer: (
    contenu: ContenuPorte,
    contexte: ContextePorte,
    reglages: ReglagesPorte,
  ) => ResultatBrut;
}

export type VerdictFinal = "publiable" | "a_corriger" | "bloque";

export interface MotifRefus {
  readonly id: string;
  readonly classe: ClasseBloquant;
  readonly statut: "echec" | "non_evalue";
  readonly raison: string;
}

export interface VerdictPorte {
  readonly versionPorte: string;
  readonly verdict: VerdictFinal;
  readonly note: number;
  readonly criteres: ReadonlyArray<ResultatCritere>;
  readonly motifs: ReadonlyArray<MotifRefus>;
  /** Critères bloquants prévus au § 4.1 mais pas encore dans le registre (squelette Q2). */
  readonly criteresAbsents: ReadonlyArray<string>;
  /**
   * Parmi `criteresAbsents`, les six contrôles jamais écrits (liste fermée, `non-branches.ts`) :
   * « non évalué, pas encore branché » est consigné ici et ne produit PAS de motif.
   */
  readonly nonBranchesToleres?: ReadonlyArray<{ readonly id: string; readonly raison: string }>;
  readonly seuilsFiges: ReglagesPorte;
}
