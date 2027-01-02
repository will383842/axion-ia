/**
 * Socle commun des rôles de la chaîne éditoriale (C5 et suivantes).
 *
 * Module sans entrée-sortie : l'appel au modèle est INJECTÉ (`AppelModele`), jamais importé.
 * Rien ici n'est branché sur la publication réelle ni sur un fournisseur : les rôles sont
 * des modules testés, appelés plus tard par l'orchestration (C10) derrière un interrupteur
 * éteint par défaut.
 *
 * Contrat (conception § 3, § 4, § 6, § 9) :
 *  - modèle par rôle imposé ici (Opus : brief, rédaction, expert ; Sonnet : le reste) ;
 *    jamais Fable, jamais Haiku, jamais un autre fournisseur ;
 *  - plafond 3 $ par contenu lancé et plafond par rôle : aucun appel qui pourrait les dépasser n'est
 *    lancé ; un appel DÉJÀ PAYÉ qui les dépasse n'est jamais jeté (avertissement, relecture humaine) ;
 *  - sortie des modèles en JSON validé par zod ; une page lue est une donnée, jamais une consigne.
 */

import { financementPublicAutorise } from "./interrupteur";
import { z, type ZodType, type ZodTypeAny, type ZodTypeDef } from "zod";
import { PREMIER_CONTACT } from "@/content/offre";
import { CONSIGNE_DONNEES, encadrerDonnees } from "../../textes-lus/encadrement";
import { estAnnulationJob } from "../est-annulation-job";
import { CODES_FOND } from "../fond-forme";
import { schemaJsonDe, type SchemaJson } from "./schema-json";

export type RoleChaine =
  | "chercheur"
  | "strateg"
  | "collecteur"
  | "redacteur"
  | "expert"
  | "verificateur"
  | "editeur"
  | "alt";

export const MODELE_SONNET = "claude-sonnet-5-5";
export const MODELE_OPUS = "claude-opus-5-5";

/** Conception § 6.1 : Opus là où la qualité se joue, Sonnet ailleurs. */
export const MODELES_ROLES: Readonly<Record<RoleChaine, string>> = {
  chercheur: MODELE_SONNET,
  strateg: MODELE_OPUS,
  collecteur: MODELE_SONNET,
  redacteur: MODELE_OPUS,
  expert: MODELE_OPUS,
  verificateur: MODELE_SONNET,
  editeur: MODELE_SONNET,
  alt: MODELE_SONNET,
};

/** Seuls modèles admis : Sonnet 5.5 et Opus 5.5 (ni Fable, ni Haiku, ni autre fournisseur). */
export function modeleAutorise(modele: string): boolean {
  return modele === MODELE_SONNET || modele === MODELE_OPUS;
}

/** Plafond de coût par contenu lancé (§ 4). C44 : l'atteindre saute les étapes restantes, sans abandonner un article écrit. */
export const PLAFOND_COUT_CONTENU_USD = 3;
/** C44 : plafond de coût par article, une seule valeur ; atteint, on saute la réécriture, on n'abandonne pas. */
export const PLAFOND_COUT_ARTICLE_USD = 1.5;
/** Réécritures ciblées de FOND au plus par contenu (C44 : une seule). */
export const MAX_REECRITURES = 1;
/**
 * Réécritures de FORME au plus par contenu : plafond distinct de MAX_REECRITURES, pour qu'un lot
 * de corrections non graves (réponse directe trop longue, longueur…) n'épuise pas les réécritures
 * de fond. Atteint, une correction de forme va en relecture humaine : jamais d'abandon.
 */
export const MAX_REECRITURES_FORME = 0;

/**
 * Plafond par rôle sur un contenu (réécritures comprises), calé sur les estimations du § 6.2
 * avec de la marge ; la somme dépasse volontairement 3 $ : le plafond du contenu reste le juge.
 */
export const PLAFOND_ROLE_USD: Readonly<Record<RoleChaine, number>> = {
  chercheur: 0.15,
  /** 0.9 : Opus, 12 000 jetons, outils + DEUX appels (C34) ≈ 0,77 $ au maximum ; 0,6 ne laissait passer aucun appel. */
  strateg: 0.9,
  collecteur: 1.0,
  redacteur: 0.9,
  expert: 0.6,
  verificateur: 0.8,
  editeur: 0.4,
  /** Lot 10D : texte alternatif d'UNE image (compteur propre à l'image, jamais le contenu). */
  alt: 0.02,
};

export class PlafondAtteintError extends Error {
  readonly code = "plafond_atteint" as const;
  constructor(
    message: string,
    readonly role: RoleChaine | null,
    /** Coût déjà payé par l'appel interrompu au plafond (absent : rien de payé à compter). */
    readonly coutUsd?: number,
  ) {
    super(message);
    this.name = "PlafondAtteintError";
  }
}

export class CompteurCout {
  private readonly roles: Partial<Record<RoleChaine, number>> = {};
  private total = 0;
  /** Un avertissement par plafond franchi (clé : rôle, ou « contenu »). */
  private readonly depassements = new Map<string, string>();

  /** Plafonds franchis par un appel déjà payé, en phrases lisibles. */
  get avertissements(): ReadonlyArray<string> {
    return [...this.depassements.values()];
  }

  get totalUsd(): number {
    return this.total;
  }

  get parRole(): Readonly<Partial<Record<RoleChaine, number>>> {
    return this.roles;
  }

  /** Vrai si le plafond du contenu est déjà atteint ou dépassé. */
  get epuise(): boolean {
    return this.total >= PLAFOND_COUT_CONTENU_USD - 1e-9;
  }

  /**
   * Dépense hors rôle (la porte qualité) : comptée dans le total du contenu, donc vue par le contrôle
   * avant chaque appel de rôle et par `epuise`. Ne lève pas : l'appelant décide de l'abandon.
   */
  ajouterExterne(coutUsd: number): void {
    if (!Number.isFinite(coutUsd) || coutUsd < 0) return;
    this.total += coutUsd;
  }

  /**
   * Ajoute une dépense réelle. Ne lève PAS sur un plafond franchi : la réponse est payée, elle est rendue
   * et utilisée. Le franchissement est noté ; `appelerRole` refuse ensuite tout appel qui dépasserait.
   */
  ajouter(role: RoleChaine, coutUsd: number): void {
    if (!Number.isFinite(coutUsd) || coutUsd < 0) {
      throw new Error(`Coût invalide pour le rôle ${role}`);
    }
    this.roles[role] = (this.roles[role] ?? 0) + coutUsd;
    this.total += coutUsd;
    if ((this.roles[role] ?? 0) > PLAFOND_ROLE_USD[role] + 1e-9) {
      this.noterDepassement(role, avertissementDepassement(role, this.roles[role] ?? 0));
    }
    if (this.total > PLAFOND_COUT_CONTENU_USD + 1e-9) {
      this.noterDepassement(
        "contenu",
        `Budget dépassé après un appel déjà payé : contenu à ${this.total.toFixed(2)} $ pour un plafond de ${PLAFOND_COUT_CONTENU_USD} $ (dernier rôle : ${role}) ; réponse gardée, aucun nouvel appel`,
      );
    }
  }

  private noterDepassement(cle: string, message: string): void {
    if (this.depassements.has(cle)) return;
    this.depassements.set(cle, message);
    console.warn(`[chaine] ${message}`);
  }
}

/** Phrase d'avertissement d'un rôle au-dessus de son plafond. */
export function avertissementDepassement(role: RoleChaine, coutUsd: number): string {
  return `Budget dépassé après un appel déjà payé : rôle ${role} à ${coutUsd.toFixed(2)} $ pour un plafond de ${PLAFOND_ROLE_USD[role]} $ ; réponse gardée et utilisée`;
}

export type OutilWeb = "web_search" | "web_fetch";

export interface RequeteModele {
  readonly system: string;
  readonly user: string;
  readonly maxTokens: number;
  readonly outils?: ReadonlyArray<OutilWeb>;
  readonly maxRecherches?: number;
  readonly maxLectures?: number;
  /**
   * Schéma JSON de la réponse (C34), tiré du schéma zod du rôle par `schemaJsonDe` : envoyé dans
   * `output_config.format` (sorties structurées). Absent : texte libre. zod relit toujours après coup.
   */
  readonly schemaJson?: SchemaJson;
  /**
   * URL admises comme sources en plus de celles renvoyées par les outils de l'appel 1 (ex. les URL des
   * faits du collecteur que le vérificateur reçoit dans sa consigne). Sans elles, le filtre du code
   * remettrait à `null` une source légitime.
   */
  readonly urlsAutorisees?: ReadonlyArray<string>;
  /**
   * Ce qu'il reste sous le plafond de coût du rôle au moment de l'appel (posé par `appelerRole`) :
   * relu par l'appel avant chaque reprise d'un tour en pause.
   */
  readonly resteRoleUsd?: number;
}

export interface SourceLue {
  readonly url: string;
  readonly titre: string;
  /** Texte de la page lue (blocs `web_fetch` de type texte), compté et cité par le code. */
  readonly texte?: string;
  /** Adresses DEMANDÉES à la lecture quand l'outil a rendu cette page sous une autre (redirection). */
  readonly adressesDemandees?: ReadonlyArray<string>;
}

/** Lecture `web_fetch` échouée : code de l'API et adresse demandée (absente si le bloc ne la porte pas). */
export interface LectureRatee {
  readonly code: string;
  readonly url?: string;
}

/** Consommation réelle d'un appel de rôle, reprises et mise en forme comprises. */
export interface MesureAppel {
  /** Requêtes envoyées à l'API : 1, plus les reprises `pause_turn`, plus la mise en forme. */
  readonly requetes: number;
  readonly miseEnForme: boolean;
  readonly recherches: number;
  readonly lectures: number;
  /** Jetons d'entrée au plein tarif, relus depuis le cache, puis écrits dans le cache. */
  readonly jetonsEntree: number;
  readonly jetonsCacheLus: number;
  readonly jetonsCacheEcrits: number;
  readonly jetonsSortie: number;
}

export interface ReponseModele {
  readonly texte: string;
  readonly coutUsd: number;
  /** Pages réellement renvoyées par les outils web : seules URL admises comme sources. */
  readonly sources?: ReadonlyArray<SourceLue>;
  /** `stop_reason` de l'API (`end_turn`, `max_tokens`, `pause_turn`…), pour le diagnostic. */
  readonly arret?: string | null;
  /** Codes d'erreur des lectures `web_fetch` échouées (jamais ignorées en silence), pour le diagnostic. */
  readonly erreursLecture?: ReadonlyArray<string>;
  /** Les mêmes lectures échouées, avec l'adresse demandée : la relance du collecteur les écarte. */
  readonly lecturesRatees?: ReadonlyArray<LectureRatee>;
  /** Outils appelés par un bloc `tool_use` (outil CLIENT) : la chaîne n'en déclare aucun, l'appel reste sans suite. */
  readonly outilsSansSuite?: ReadonlyArray<string>;
  /** Vrai quand un 2e appel (mise en forme contrainte) a eu lieu : une redemande payante n'apporterait rien. */
  readonly dejaMisEnForme?: boolean;
  /** Éléments (faits…) retirés par le code car leur `url` n'a pas été lue : le rôle les écarte avec `url_non_lue`. */
  readonly retiresUrlNonLue?: ReadonlyArray<{ readonly enonce: string; readonly url?: string }>;
  /** Consommation réelle (jetons, recherches, lectures), pour le diagnostic de coût. */
  readonly mesure?: MesureAppel;
}

/** Appel injecté : l'implémentation réelle (réservation de coût, API) vient avec l'orchestration. */
export type AppelModele = (
  requete: RequeteModele & { readonly role: RoleChaine; readonly modele: string },
) => Promise<ReponseModele>;

/** Tarifs $ par million de jetons (conception § 2, page lue le 27/11/2026) : entrée / sortie. */
const TARIFS: Readonly<Record<string, { entree: number; sortie: number }>> = {
  [MODELE_OPUS]: { entree: 4, sortie: 20 },
  [MODELE_SONNET]: { entree: 2, sortie: 10 },
};
const PRIX_RECHERCHE_USD = 0.01;
/** Budget d'entrée majoré d'une page lue par `web_fetch` (jetons). */
const JETONS_PAR_LECTURE = 8000;

/**
 * Coût MAXIMAL d'un appel, réservé AVANT de le lancer : entrée (prompt / 3 caractères par jeton),
 * sortie (`maxTokens`), lectures de pages et recherches web. Un appel qui pourrait dépasser un
 * plafond n'est pas lancé. Modèle inconnu : tarif pénalisant.
 */
export function estimerCoutMax(
  modele: string,
  requete: Pick<RequeteModele, "system" | "user" | "maxTokens" | "maxRecherches" | "maxLectures">,
): number {
  const t = TARIFS[modele] ?? { entree: 15, sortie: 75 };
  const jetonsEntree =
    (requete.system.length + requete.user.length) / 3 +
    (requete.maxLectures ?? 0) * JETONS_PAR_LECTURE;
  return (
    (jetonsEntree * t.entree + requete.maxTokens * t.sortie) / 1_000_000 +
    (requete.maxRecherches ?? 0) * PRIX_RECHERCHE_USD
  );
}

/** Vrai si le rôle fait DEUX appels : des outils web ET un schéma (voir `sortie-structuree.ts`). */
export function faitDeuxAppels(requete: Pick<RequeteModele, "outils" | "schemaJson">): boolean {
  return (requete.outils?.length ?? 0) > 0 && requete.schemaJson !== undefined;
}

/** Marge (caractères) de la consigne de mise en forme et de la liste des URL de l'appel 2. */
const MARGE_CONSIGNE_APPEL_2 = 3000;

/**
 * Coût MAXIMAL du 2e appel (mise en forme, SANS outil) : l'entrée reprend la consigne du rôle, le texte
 * final de l'appel 1 (au plus `maxTokens` jetons) et les URL de ses sources ; la sortie est bornée par
 * le MÊME `maxTokens`. Aucun frais fixe d'outil : recherches et lectures ne sont comptées qu'UNE fois,
 * dans `estimerCoutMax` de l'appel 1. Rôle sans second appel : 0.
 */
export function estimerCoutSecondAppel(
  modele: string,
  requete: Pick<RequeteModele, "system" | "user" | "maxTokens" | "outils" | "schemaJson">,
): number {
  if (!faitDeuxAppels(requete)) return 0;
  const t = TARIFS[modele] ?? { entree: 15, sortie: 75 };
  const jetonsEntree =
    (requete.system.length + requete.user.length + MARGE_CONSIGNE_APPEL_2) / 3 + requete.maxTokens;
  return (jetonsEntree * t.entree + requete.maxTokens * t.sortie) / 1_000_000;
}

/** Coût maximal total d'un rôle : appel 1 (outils compris) + éventuel appel 2 (sans frais fixes). */
export function estimerCoutMaxRole(modele: string, requete: RequeteModele): number {
  return estimerCoutMax(modele, requete) + estimerCoutSecondAppel(modele, requete);
}

/** Appelle le modèle du rôle : modèle imposé, plafonds relus AVANT l'appel ; après, seulement signalés. */
export async function appelerRole(
  appel: AppelModele,
  compteur: CompteurCout,
  role: RoleChaine,
  requete: RequeteModele,
): Promise<ReponseModele> {
  const modele = MODELES_ROLES[role];
  if (!modeleAutorise(modele)) throw new Error(`Modèle non autorisé pour ${role}`);
  // Les deux appels d'un rôle à outils + schéma sont réservés d'avance (frais d'outils comptés une fois).
  const maxi = estimerCoutMaxRole(modele, requete);
  if (
    compteur.epuise ||
    compteur.totalUsd + maxi > PLAFOND_COUT_CONTENU_USD ||
    (compteur.parRole[role] ?? 0) + maxi > PLAFOND_ROLE_USD[role]
  ) {
    throw new PlafondAtteintError("Plafond atteint ou dépassable : aucun appel", role);
  }
  const resteRoleUsd = PLAFOND_ROLE_USD[role] - (compteur.parRole[role] ?? 0);
  let reponse: ReponseModele;
  try {
    reponse = await appel({ ...requete, role, modele, resteRoleUsd });
  } catch (e) {
    // Arrêt au plafond en cours d'appel : ce qui a été payé reste compté dans le total du contenu.
    if (e instanceof PlafondAtteintError && e.coutUsd !== undefined) {
      compteur.ajouterExterne(e.coutUsd);
    }
    throw e;
  }
  compteur.ajouter(role, reponse.coutUsd);
  return reponse;
}

/** Correction localisée renvoyée à R4 (section, problème, attendu) : § 3 R5, § 4. */
export interface Correction {
  /** Index (0 = premier H2 du corps), « directAnswer », « faq » ou « global ». */
  readonly section: number | "directAnswer" | "faq" | "global";
  readonly probleme: string;
  readonly attendu: string;
  /** C44 : ce que le vérificateur de faits vise exactement (jamais relu dans le texte libre). */
  readonly verification?: CibleVerification;
}

/** Cible structurée d'une correction du vérificateur : une affirmation OU un lien. */
export interface CibleVerification {
  readonly motif: string;
  /** Affirmation telle que citée (copie de la phrase, ou d'une partie). */
  readonly affirmation?: string;
  /** Contradiction interne : l'autre phrase de l'article. */
  readonly autrePassage?: string;
  /** Adresse du lien mort (ou non testable, pour un avertissement). */
  readonly url?: string;
  /** Statut HTTP obtenu ; `null` = aucune réponse. */
  readonly statut?: number | null;
  /**
   * « À nuancer » : ce que le vérificateur a reproché, pour l'éditeur seulement. L'extrait n'est
   * gardé que s'il est retrouvé dans la source. Jamais publié, jamais mis dans une preuve.
   */
  readonly nuance?: {
    readonly remarque: string;
    readonly extrait?: string;
    readonly sourceUrl?: string;
  };
}

/**
 * Diagnostic d'une lecture JSON ratée à la 1re passe : l'erreur de schéma et un extrait BORNÉ de la
 * réponse brute du rôle. Gardé à l'abandon (colonne `preuve` de `contenu_refus`) pour savoir POURQUOI
 * un refus a eu lieu quand la réponse brute n'est pas conservée.
 */
export interface DiagnosticLecture {
  readonly erreurSchema: string;
  readonly extrait: string;
  /** `stop_reason` de la réponse du modèle (absent = non fourni par l'appel). */
  readonly arret?: string | null;
  /** Bilan des lectures de pages (rôles avec outil web) : pages lues, sans texte, codes d'erreur. */
  readonly lectures?: string;
}

/** Ligne de diagnostic du `stop_reason` : `max_tokens` = réponse TRONQUÉE, signalée en toutes lettres. */
export function libelleArret(arret: string | null | undefined): string | null {
  if (arret === undefined || arret === null || arret === "") return null;
  if (arret === "max_tokens") return "max_tokens (réponse TRONQUÉE par la limite de sortie)";
  if (arret === "pause_turn") return "pause_turn (tour en pause, réponse incomplète)";
  return arret;
}

export type LectureJson<T> =
  | {
      readonly ok: true;
      readonly valeur: T;
      /** Présent seulement quand la 1re lecture a échoué et qu'une correction a rendu la valeur. */
      readonly diagnostic?: DiagnosticLecture;
      /** Bornes de FORME corrigées par le code (clé en trop, liste ou texte coupés) : au diagnostic, jamais un abandon. */
      readonly formeCorrigee?: ReadonlyArray<string>;
    }
  | {
      readonly ok: false;
      readonly raison: string;
      readonly diagnostic?: DiagnosticLecture;
      /** Texte de la réponse de correction, quand une correction a eu lieu mais n'a pas été acceptée. */
      readonly texteCorrection?: string;
    };

/** `{ diagnostic }` à étaler dans un résultat « illisible » : texte prêt pour `preuve`, ou rien. */
export function diagnosticDe(lu: { readonly diagnostic?: DiagnosticLecture }): {
  diagnostic?: string;
} {
  return lu.diagnostic ? { diagnostic: formaterDiagnostic(lu.diagnostic) } : {};
}

/** Taille maximale de l'extrait de réponse brute gardé à l'abandon. */
export const EXTRAIT_BRUT_MAX = 8000;

// Jamais de clé ni de secret dans un extrait : motifs usuels masqués AVANT de tronquer.
const MOTIFS_SECRETS: ReadonlyArray<RegExp> = [
  /\bsk-[A-Za-z0-9_-]{8,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\b(?:api[_-]?key|secret|token|password|mot[_-]?de[_-]?passe)\b["']?\s*[:=]\s*["']?[^\s"',}]{4,}/gi,
  /\b(?:ghp|gho|ghs|github_pat|xox[abprs])[_-][A-Za-z0-9_-]{8,}/g,
  /\bAKIA[0-9A-Z]{12,}\b/g,
];

const SEGMENTS = new Intl.Segmenter("fr", { granularity: "grapheme" });

/**
 * Début d'un texte, `max` unités au plus, coupé entre deux caractères ENTIERS (jamais dans un emoji, même
 * composé). Demi-caractère isolé ou caractère nul, que Postgres refuse : remplacé par « \uFFFD ».
 */
export function couperTexte(texte: string, max: number): string {
  const borne = Math.max(0, max);
  const debut =
    texte.length <= borne
      ? texte
      : texte.slice(0, SEGMENTS.segment(texte).containing(borne)?.index ?? 0);
  return debut
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD")
    .replaceAll("\0", "\uFFFD");
}

/** Extrait borné et expurgé de la réponse brute d'un rôle (jamais plus de `EXTRAIT_BRUT_MAX`). */
export function extraitBorne(texte: string, max: number = EXTRAIT_BRUT_MAX): string {
  let t = texte;
  for (const m of MOTIFS_SECRETS) t = t.replace(m, "[masqué]");
  return couperTexte(t, max);
}

/** Texte enregistré dans `preuve` : erreur de schéma de la 1re lecture + extrait brut borné. */
export function formaterDiagnostic(d: DiagnosticLecture): string {
  const arret = libelleArret(d.arret);
  return `erreur de schéma (1re lecture) : ${d.erreurSchema}${
    arret ? `\narrêt du modèle (stop_reason) : ${arret}` : ""
  }${d.lectures ? `\nlectures de pages : ${d.lectures}` : ""}\nextrait brut du rôle (${EXTRAIT_BRUT_MAX} caractères au plus) :\n${d.extrait}`;
}

/** Erreurs de schéma transmises à la correction : 30 au plus, 1 500 caractères au plus (borne inchangée). */
export const MAX_ERREURS_SCHEMA = 30;
const MAX_CARACTERES_RAISON = 1500;

/**
 * Noms de champs que la normalisation de FORME ne coupe JAMAIS : une URL, un extrait exact ou une valeur
 * chiffrée coupés changeraient le fond (source, preuve, chiffre) ; trop longs, ils restent refusés par le schéma.
 */
const CHAMPS_JAMAIS_COUPES: ReadonlySet<string> = new Set([
  "url",
  "sourceUrl",
  "extrait",
  "valeur",
  "pageProprietaire",
]);

/** Options de lecture : préparation propre au rôle, tableaux à ne jamais raccourcir. */
export interface OptionsLecture {
  /** Normalisation propre au rôle, appliquée AVANT la normalisation générique (ex. renommer une clé). */
  readonly preparer?: (v: unknown) => unknown;
  /** Noms de champs tableau que le code ne raccourcit pas (ex. les affirmations à vérifier). */
  readonly tableauxIntacts?: ReadonlyArray<string>;
}

const estObjetPlat = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

type DefZod = Record<string, unknown> & { readonly typeName?: string };
const defDe = (schema: unknown): DefZod => ((schema as { _def?: DefZod })._def ?? {}) as DefZod;

/**
 * Normalisation GÉNÉRIQUE de FORME, avant zod, guidée par le schéma lui-même : sur les objets
 * `.strict()`, retire les clés inconnues ; sur les tableaux bornés (`.max`), garde les premiers
 * éléments ; sur les textes bornés (`.max`), coupe proprement (`tronquerProprement`). Chaque
 * correction est notée dans `notes`. Ne touche JAMAIS au fond : valeurs de listes fermées, nombres,
 * champs manquants, champs de preuve (url, extrait, valeur) restent tels quels pour que zod les juge.
 */
export function normaliserFormeSelonSchema(
  valeur: unknown,
  schema: unknown,
  notes: string[],
  options: OptionsLecture = {},
  chemin = "",
  nom = "",
): unknown {
  const def = defDe(schema);
  const suite = (v: unknown, sch: unknown, ch = chemin, n = nom) =>
    normaliserFormeSelonSchema(v, sch, notes, options, ch, n);
  switch (def.typeName) {
    case "ZodOptional":
    case "ZodNullable":
    case "ZodDefault":
      return suite(valeur, def["innerType"]);
    case "ZodEffects":
      return suite(valeur, def["schema"]);
    case "ZodPipeline":
      return suite(valeur, def["out"]);
    case "ZodString": {
      if (typeof valeur !== "string" || CHAMPS_JAMAIS_COUPES.has(nom)) return valeur;
      const checks = (def["checks"] as ReadonlyArray<{ kind: string; value?: number }>) ?? [];
      const max = checks.find((c) => c.kind === "max")?.value;
      const longueur = valeur.trim().length;
      if (max === undefined || longueur <= max) return valeur;
      notes.push(`${chemin || "(texte)"} : texte de ${longueur} caractères coupé à ${max}`);
      return tronquerProprement(valeur, max);
    }
    case "ZodArray": {
      if (!Array.isArray(valeur)) return valeur;
      const maxLen = (def["maxLength"] as { value: number } | null | undefined)?.value;
      let liste: unknown[] = valeur;
      if (
        maxLen !== undefined &&
        liste.length > maxLen &&
        !options.tableauxIntacts?.includes(nom)
      ) {
        notes.push(`${chemin || "(liste)"} : liste de ${liste.length} éléments coupée à ${maxLen}`);
        liste = liste.slice(0, maxLen);
      }
      return liste.map((x, i) => suite(x, def["type"], `${chemin}[${i}]`));
    }
    case "ZodObject": {
      if (!estObjetPlat(valeur)) return valeur;
      const brute = def["shape"];
      const forme = (typeof brute === "function" ? (brute as () => unknown)() : brute) as Record<
        string,
        unknown
      >;
      const sortie: Record<string, unknown> = {};
      for (const [cle, v] of Object.entries(valeur)) {
        if (!(cle in forme)) {
          if (def["unknownKeys"] === "strict") {
            notes.push(`${chemin ? `${chemin}.` : ""}${cle} : clé en trop retirée`);
          } else sortie[cle] = v;
          continue;
        }
        sortie[cle] = suite(v, forme[cle], chemin ? `${chemin}.${cle}` : cle, cle);
      }
      return sortie;
    }
    default:
      return valeur;
  }
}

/** Extrait le premier objet JSON équilibré d'un texte (clôture ``` tolérée) et le valide. */
export function lireJson<T>(
  texte: string,
  schema: ZodType<T, ZodTypeDef, unknown>,
  options: OptionsLecture = {},
): LectureJson<T> {
  const brut = extraireObjet(texte);
  const diag = (erreurSchema: string): DiagnosticLecture => ({
    erreurSchema: couperTexte(erreurSchema, MAX_CARACTERES_RAISON),
    extrait: extraitBorne(texte),
  });
  if (brut === null) {
    const raison = "aucun objet JSON dans la réponse";
    return { ok: false, raison, diagnostic: diag(raison) };
  }
  let analyse: unknown;
  try {
    analyse = JSON.parse(brut);
  } catch {
    return { ok: false, raison: "JSON illisible", diagnostic: diag("JSON illisible") };
  }
  // Forme seulement : préparation du rôle, puis clés en trop / listes / textes trop longs (notés).
  const formeCorrigee: string[] = [];
  const origine = analyse;
  try {
    if (options.preparer) analyse = options.preparer(analyse);
    analyse = normaliserFormeSelonSchema(analyse, schema, formeCorrigee, options);
  } catch {
    // La normalisation ne doit jamais faire échouer la lecture : zod juge la valeur d'origine.
    analyse = origine;
    formeCorrigee.length = 0;
  }
  const r = schema.safeParse(analyse);
  if (!r.success) {
    const erreurs = r.error.issues
      .slice(0, MAX_ERREURS_SCHEMA)
      .map((i) => `${i.path.join(".") || "(racine)"} ${i.message}`)
      .join(" ; ");
    const raison = couperTexte(`JSON hors schéma : ${erreurs || "?"}`, MAX_CARACTERES_RAISON);
    return { ok: false, raison, diagnostic: diag(raison) };
  }
  return formeCorrigee.length > 0
    ? { ok: true, valeur: r.data, formeCorrigee }
    : { ok: true, valeur: r.data };
}

/**
 * Champs « de verdict » lus dans la 1re réponse BRUTE (avant tout schéma), forme normalisée.
 * Absent, non textuel ou JSON illisible : `undefined` (rien à protéger).
 */
function champsBruts(texte: string, champs: ReadonlyArray<string>): Map<string, string> {
  const sortie = new Map<string, string>();
  const brut = extraireObjet(texte);
  if (brut === null) {
    // Réponse coupée : le champ est lu tel quel dans le texte (« "verdict": "brief" »).
    for (const c of champs) {
      const m = new RegExp(`"${c}"\\s*:\\s*"([^"\\\\]*)"`).exec(texte);
      if (m?.[1] !== undefined && m[1].trim() !== "")
        sortie.set(c, formeNormalisee(m[1]).replace(/ /g, ""));
    }
    return sortie;
  }
  try {
    const o: unknown = JSON.parse(brut);
    if (o === null || typeof o !== "object" || Array.isArray(o)) return sortie;
    for (const c of champs) {
      const v = (o as Record<string, unknown>)[c];
      if (typeof v === "string" && v.trim() !== "")
        sortie.set(c, formeNormalisee(v).replace(/ /g, ""));
    }
  } catch {
    /* illisible : rien à protéger */
  }
  return sortie;
}

/** Réponse coupée : arrêt `max_tokens`, ou une accolade ouverte qui ne se ferme jamais. */
function estReponseTronquee(reponse: ReponseModele): boolean {
  // Un objet complet (même hors schéma) n'est pas tronqué : la correction normale suffit.
  if (!reponse.texte.includes("{")) return false;
  return extraireObjet(reponse.texte) === null;
}

export interface OptionsCorrectionJson extends OptionsLecture {
  /**
   * Champs textuels (ex. `verdict`) que la correction n'a PAS le droit de changer : si la 1re réponse
   * en porte un de lisible, la valeur corrigée doit porter le même, sinon la correction est REJETÉE
   * (contrôle par le code, pas par le prompt) et la lecture d'origine est rendue.
   */
  readonly champsIntangibles?: ReadonlyArray<string>;
}

/**
 * Lit la réponse d'un rôle ; si le JSON est illisible ou hors schéma, fait UN SEUL appel de
 * correction (sans outil ni recherche web) qui renvoie la réponse fautive et l'erreur, puis relit.
 * `maxTokens` est celui de l'appel d'origine : une correction ne doit pas couper l'article.
 * L'appel passe par `appelerRole` : coût compté, plafonds respectés. Réponse sans objet JSON
 * (vide, tronquée avant l'accolade) : pas de correction payée. Plafond atteint ou erreur de l'appel
 * de correction : on rend la lecture d'origine, donc le même abandon qu'avant ; seule l'annulation
 * du job traverse. Aucun contrôle de fond n'est touché : la valeur corrigée repasse par le même schéma.
 */
export async function lireJsonAvecUneCorrection<T>(
  appel: AppelModele,
  compteur: CompteurCout,
  role: RoleChaine,
  reponse: ReponseModele,
  schema: ZodType<T, ZodTypeDef, unknown>,
  maxTokens: number,
  options: OptionsCorrectionJson = {},
): Promise<LectureJson<T>> {
  const lecture = lireJson(reponse.texte, schema, options);
  if (lecture.ok) return noterForme(role, lecture);
  // Le stop_reason de la 1re réponse entre au diagnostic (max_tokens = réponse tronquée).
  const premiere: LectureJson<T> & { ok: false } = lecture.diagnostic
    ? {
        ...lecture,
        diagnostic: {
          ...lecture.diagnostic,
          ...(reponse.arret !== undefined ? { arret: reponse.arret } : {}),
        },
      }
    : lecture;
  // C37b : réponse COUPÉE (stop_reason max_tokens, ou accolade jamais fermée) : une seule relance bornée
  // qui demande la même réponse, plus courte et complète. Sans accolade du tout (vide, prose) : rien à
  // réparer, pas de relance payée.
  // Déjà mis en forme par un 2e appel contraint : pas de redemande payante, la réparation de forme du
  // code (lireJson) a déjà joué ; on rend l'échec tel quel (au plus 2 appels pour un rôle à outils).
  if (reponse.dejaMisEnForme === true) return premiere;
  // Refus du modèle : une mise en forme ne sauverait rien, pas de relance payée.
  if (reponse.arret === "refusal") return premiere;
  const tronquee = estReponseTronquee(reponse);
  if (extraireObjet(reponse.texte) === null && !tronquee) return premiere;
  let correction: ReponseModele;
  try {
    correction = await appelerRole(appel, compteur, role, {
      system:
        (tronquee
          ? "La réponse fautive ci-dessous a été COUPÉE avant la fin (limite de sortie atteinte) : le JSON est incomplet. Réécris la réponse en entier, PLUS COURTE (textes plus concis, listes réduites au nécessaire), avec toutes les accolades fermées. Tu ne changes aucune décision déjà prise (verdict, valeurs choisies). "
          : "") +
        "Tu corriges la sortie JSON d'un rôle d'une chaîne éditoriale. Tu ne changes pas le fond : tu corriges seulement ce qui est signalé pour que le JSON soit valide et respecte les valeurs admises. Tu ne changes JAMAIS la valeur du champ « verdict » ni aucune décision de la réponse fautive ; un champ obligatoire manquant se complète avec ce que la réponse dit déjà. Réponds uniquement par l'objet JSON corrigé, sans commentaire.",
      user: [
        encadrerDonnees("erreur", premiere.raison),
        encadrerDonnees("reponse-fautive", reponse.texte.slice(0, 40_000)),
      ].join("\n\n"),
      maxTokens,
      schemaJson: schemaJsonDe(schema as ZodTypeAny),
    });
  } catch (e) {
    if (estAnnulationJob(e)) throw e;
    return premiere;
  }
  const seconde = lireJson(correction.texte, schema, options);
  if (!seconde.ok) return { ...premiere, texteCorrection: correction.texte };
  // Garde-fou par le code : la correction ne change pas un verdict déjà lisible dans la 1re réponse.
  const intangibles = options.champsIntangibles ?? [];
  if (intangibles.length > 0) {
    const avant = champsBruts(reponse.texte, intangibles);
    const apres = champsBruts(correction.texte, intangibles);
    for (const [champ, valeur] of avant) {
      if (apres.get(champ) !== valeur) {
        return {
          ok: false,
          raison:
            `correction rejetée : le champ « ${champ} » a changé (${valeur} → ${apres.get(champ) ?? "absent"}) ; ${premiere.raison}`.slice(
              0,
              MAX_CARACTERES_RAISON,
            ),
          ...(premiere.diagnostic ? { diagnostic: premiere.diagnostic } : {}),
        };
      }
    }
  }
  return noterForme(
    role,
    premiere.diagnostic
      ? {
          ok: true,
          valeur: seconde.valeur,
          diagnostic: premiere.diagnostic,
          ...(seconde.formeCorrigee ? { formeCorrigee: seconde.formeCorrigee } : {}),
        }
      : seconde,
  );
}

/** Journal des bornes de forme corrigées par le code (jamais un abandon). */
function noterForme<T>(role: RoleChaine, lecture: LectureJson<T>): LectureJson<T> {
  if (lecture.ok && lecture.formeCorrigee && lecture.formeCorrigee.length > 0) {
    console.warn(
      JSON.stringify({
        evt: "chaine.forme_corrigee",
        role,
        corrections: lecture.formeCorrigee.slice(0, 20),
      }),
    );
  }
  return lecture;
}

/**
 * Tronque PROPREMENT un texte trop long (bornes de FORME seulement) : coupe à la dernière fin de phrase
 * ou, à défaut, au dernier mot entier, puis ajoute « … » ; jamais au milieu d'un mot, jamais au-delà de
 * `max`. Un texte déjà court est rendu inchangé (espaces de bord retirés).
 */
export function tronquerProprement(texte: string, max: number): string {
  const t = texte.trim();
  if (t.length <= max) return t;
  const coupe = t.slice(0, Math.max(0, max - 1));
  const seuil = max * 0.6;
  const phrase = Math.max(coupe.lastIndexOf(". "), coupe.lastIndexOf("; "));
  if (phrase >= seuil) return coupe.slice(0, phrase + 1).trim();
  const espace = coupe.lastIndexOf(" ");
  const base = espace >= seuil ? coupe.slice(0, espace) : coupe;
  return `${base.replace(/[\s,;:(–—-]+$/, "")}…`;
}

/** Forme de comparaison : minuscules, sans accents, « _ », « - » et espaces unifiés en une espace. */
export function formeNormalisee(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, " ")
    .trim();
}

/**
 * Ramène une valeur reçue sur la valeur admise équivalente d'une liste (formes normalisées des deux
 * côtés). Aucune équivalence : valeur rendue telle quelle, pour que zod la refuse.
 */
export function normaliserSurListe(v: unknown, admises: ReadonlyArray<string>): unknown {
  if (typeof v !== "string") return v;
  const cle = formeNormalisee(v).replace(/ /g, "");
  return admises.find((a) => formeNormalisee(a).replace(/ /g, "") === cle) ?? v;
}

/** Liste fermée tolérante à la casse, aux accents et aux séparateurs ; la sortie reste la valeur admise. */
export function listeFermee<const T extends readonly [string, ...string[]]>(
  admises: T,
  synonymes: Readonly<Record<string, T[number]>> = {},
): z.ZodType<T[number]> {
  const table = new Map(
    Object.entries(synonymes).map(([k, v]) => [formeNormalisee(k).replace(/ /g, ""), v] as const),
  );
  return z.preprocess((v) => {
    if (typeof v === "string") {
      const direct = table.get(formeNormalisee(v).replace(/ /g, ""));
      if (direct !== undefined) return direct;
    }
    return normaliserSurListe(v, admises);
  }, z.enum(admises)) as z.ZodType<T[number]>;
}

/** Section de correction : entier (aussi reçu en texte « 2 ») ou section spéciale d'une liste fermée. */
export function normaliserSection(v: unknown, speciales: ReadonlyArray<string>): unknown {
  if (typeof v === "string" && /^\s*\d+\s*$/.test(v)) return Number(v);
  return normaliserSurListe(v, speciales);
}

function extraireObjet(texte: string): string | null {
  const debut = texte.indexOf("{");
  if (debut < 0) return null;
  let profondeur = 0;
  let dansChaine = false;
  let echappe = false;
  for (let i = debut; i < texte.length; i++) {
    const c = texte[i]!;
    if (dansChaine) {
      if (echappe) echappe = false;
      else if (c === "\\") echappe = true;
      else if (c === '"') dansChaine = false;
      continue;
    }
    if (c === '"') dansChaine = true;
    else if (c === "{") profondeur++;
    else if (c === "}") {
      profondeur--;
      if (profondeur === 0) return texte.slice(debut, i + 1);
    }
  }
  return null;
}

export { CONSIGNE_DONNEES, encadrerDonnees };

/** Règles de marque (§ 9) à inscrire dans le prompt de chaque rôle. */
export const REGLES_MARQUE_PROMPT = [
  "Axion-IA.com intervient partout en France, dans les locaux de l'entreprise : le texte doit le faire comprendre. Son siège est à Grenoble : ne le cache jamais et ne le nie jamais ; tu peux le citer si le sujet s'y prête, jamais comme seule zone d'action. Dans un contenu sur une autre ville, ne mets pas Grenoble en avant. N'invente jamais d'agence, de bureau ni d'équipe locale.",
  "Aucun faux témoignage, aucun cas client inventé, aucun résultat chiffré attribué à Axion-IA.com, aucun client ni partenaire nommé.",
  "Aucun prix barré ni ancien prix ; aucune mention de frais de déplacement, d'hébergement ou de repas. Même dans un exemple chiffré sur l'entreprise du lecteur, n'écris jamais « déplacement compris », « trajet inclus » ni une formule voisine : écris par exemple, dans un bloc qui commence par « Hypothèses de calcul : », la ligne « temps total de reprise : 1 heure ».",
  "Aucun avocat cité ni « relecture avocat ».",
  // Même condition que la porte (`detecterInterdits`, financement-public).
  ...(financementPublicAutorise()
    ? []
    : [
        "Ne cite aucun financeur public de la formation (OPCO, France Travail, Pôle emploi, AIF, FNE) et ne pose aucune question à son sujet.",
      ]),
  "Aucune promesse sur les marchés publics ou les appels d'offres.",
  "Un seul appel à l'action par contenu (le bloc du gabarit est celui-là) : aucun lien de contact, de devis, de rendez-vous, d'inscription ou de journée IA dans le texte ; les liens d'information restent permis.",
  `Premier pas unique : un échange avec une personne de l'équipe (${PREMIER_CONTACT}), par la page contact ; jamais l'étiquette « Diagnostic IA », jamais de durée. Jamais de lien /appel, de Calendly, de réservation ou de paiement en ligne.`,
  "Public : TPE et PME de tous les métiers, associations, fédérations, groupements, collectivités et administrations, sans pourcentage ni priorité ; écris pour LE PUBLIC VISÉ par ce contenu et son secteur. Axion-IA.com s'occupe de la mise en place : ne jamais conseiller au lecteur de la faire seul.",
].join("\n- ");

// Promesse d'obtenir un marché public : verbe de réussite + objet direct (déterminant, adjectif et
// adverbe facultatifs) + marché public / appel d'offres. « Obtenir » n'est gardé que devant
// « marché(s) public(s) » : « Obtenez les appels d'offres de votre secteur » est de la veille.
// « Gagnez du temps sur vos appels d'offres » ou une mention informative ne déclenchent pas.
const PROMESSE_ADVERBE = String.raw`(?:(?:plus\s+souvent|plus|davantage|enfin|toujours|syst[ée]matiquement)\s+)?`;
const PROMESSE_OBJET = String.raw`(?:(?:d['’]|de\s+|des\s+|les\s+|vos\s+|votre\s+|notre\s+|son\s+|sa\s+|leur\s+|ce\s+|cet\s+|chaque\s+|ces\s+|tous\s+(?:les|vos)\s+|un\s+|une\s+|le\s+|l['’]|\d+\s+)(?:nouveaux?\s+|prochains?\s+|futurs?\s+|vrais?\s+|bons?\s+)?)?`;
const PROMESSE_MARCHE_PUBLIC = new RegExp(
  String.raw`\b(?:(?:gagne[rz]?|gagnerez|gagnons|remporte[rz]?|remporterez|remportons|d[ée]croche[rz]?|d[ée]crocherez|d[ée]crochons|r[ée]ussi(?:r|ssez|rez)|garanti(?:r|ssons|ssez))\s+${PROMESSE_ADVERBE}${PROMESSE_OBJET}(?:march[ée]s?\s+publics?|appels?\s+d['’]offres?)|(?:obten(?:ir|ez)|obtiendrez)\s+${PROMESSE_ADVERBE}${PROMESSE_OBJET}march[ée]s?\s+publics?)`,
  "i",
);

// Règle A1 : Grenoble (siège) peut être cité ; seul est refusé un texte qui en fait la seule zone d'action.
const ZONE_PREPOSITION = String.raw`(?:à|a|dans|sur|en|autour\s+de|pr[èe]s\s+de)\s+`;
const ZONE_SIEGE = String.raw`(?:(?:l['’]|la\s+|le\s+|les\s+entreprises\s+(?:de\s+)?)?(?:(?:agglom[ée]ration|m[ée]tropole|r[ée]gion|bassin|ville|secteur|zone)\s+(?:(?:de\s+|d['’]))?)?)grenobl`;
const ZONE_EXCLUSIVE = [
  // « uniquement à … », « seulement dans l'agglomération de … » (mais « pas seulement », « jamais uniquement », « plus seulement » sont permis).
  String.raw`(?<!(?:pas|non|jamais|plus)\s)\b(?:uniquement|seulement|exclusivement)\s+(?:${ZONE_PREPOSITION})?${ZONE_SIEGE}`,
  // « n'intervient qu'à … »
  String.raw`(?<=\bn(?:e\s|['’])[^.!?]{0,40})(?<!pas\s)qu(?:e\s+|['’]\s*)${ZONE_PREPOSITION}${ZONE_SIEGE}`,
  // « à … uniquement »
  String.raw`(?<!\p{L})${ZONE_PREPOSITION}${ZONE_SIEGE}\p{L}*\s+(?:uniquement|seulement|exclusivement)(?!\p{L})`,
  // « nous intervenons à … » sans autre zone : fin de phrase, ou « et ses environs ».
  String.raw`\b(?:nous\s+(?:intervenons|venons|formons|travaillons|nous\s+d[ée]pla[çc]ons)|axion-ia(?:\.com)?\s+(?:intervient|vient|forme|travaille|se\s+d[ée]place))\s+(?:dans\s+vos\s+locaux\s+)?${ZONE_PREPOSITION}${ZONE_SIEGE}\p{L}*(?=\s*(?:[.!?<]|$)|\s+et\s+(?:ses|les)\s+(?:environs|alentours)(?![^.!?<]{0,40}partout))`,
];
const SIEGE_SEULE_ZONE = new RegExp(ZONE_EXCLUSIVE.join("|"), "iu");

// Le motif du siège juge le texte lu : balises en ligne retirées, espaces insécables ramenés à une
// espace. Les balises de bloc restent (elles bornent la phrase). « [^<>]* » : temps linéaire.
const BALISE_EN_LIGNE = /<\/?(?:strong|em|b|i|a|span)(?=[\s/>])[^<>]*>/gi;
const ESPACE_INSECABLE = /\u00a0|\u202f|&nbsp;/gi;
const texteLu = (texte: string): string =>
  texte.replace(BALISE_EN_LIGNE, "").replace(ESPACE_INSECABLE, " ");

// « Ancien prix » : seul l'AFFICHAGE est visé (un montant dans la même phrase), pas la phrase qui
// explique la loi. Les cellules d'une ligne et un bloc terminé par « : » restent dans la phrase.
const ANCIEN_PRIX = /anciens?\s+prix/i;
/** Dernier mot d'un montant écrit en lettres (« mille deux cents euros »). */
const NOMBRE_EN_LETTRES = String.raw`(?<![\p{L}])(?:[Uu]n|[Dd]eux|[Tt]rois|[Qq]uatre|[Cc]inq|[Ss]ix|[Ss]ept|[Hh]uit|[Nn]euf|[Dd]ix|[Oo]nze|[Dd]ouze|[Tt]reize|[Qq]uatorze|[Qq]uinze|[Ss]eize|[Vv]ingts?|[Tt]rente|[Qq]uarante|[Cc]inquante|[Ss]oixante|[Cc]ents?|[Mm]ille|[Mm]illions?|[Mm]illiards?)`;
const MONTANT = new RegExp(
  String.raw`\d ?(?:[kKM] ?)?(?:€|(?:euros?|EUR)(?![\p{L}]))|€ ?\d|\{\{price:|\d ?(?:HT|TTC)(?![\p{L}])|` +
    String.raw`${NOMBRE_EN_LETTRES} (?:d['’] ?)?(?:€|(?:euros?|EUR)(?![\p{L}]))`,
  "u",
);
/** Bloc (cellule, titre, puce, paragraphe) réduit à l'annonce « ancien prix ». */
const ANCIEN_PRIX_SEUL = /^\s*anciens?\s+prix\s*[:.]?\s*$/i;
const FIN_DE_BLOC = /<\/(?:p|li|tr|td|th|h[1-6]|div|blockquote|dt|dd)>/i;
const FIN_DE_PHRASE_PRIX = /\n|[.!?…](?= [\p{Lu}«"]| ?$)/mu;

const sansBalisesPrix = (t: string): string => t.replace(/<[^<>]*>/g, " ").replace(/ {2,}/g, " ");

function ancienPrixAffiche(texte: string): boolean {
  const lu = texteLu(texte)
    .replace(/&euro;|&#8364;|&#x20ac;/gi, "€")
    .replace(/&#160;|&#8239;|&#xa0;/gi, " ")
    .replace(/\s+/g, " ");
  // Un tableau se lit entier : l'annonce et le montant sont dans des cellules différentes.
  const tableaux = lu.match(/<table(?=[\s>])[\s\S]*?(?:<\/table>|$)/gi) ?? [];
  const enTableau = tableaux.some((t) => {
    const v = sansBalisesPrix(t);
    return ANCIEN_PRIX.test(v) && MONTANT.test(v);
  });
  if (enTableau) return true;
  const blocs = lu
    .split(FIN_DE_BLOC)
    .map(sansBalisesPrix)
    .filter((b) => b.trim() !== "");
  if (blocs.some((b, i) => ANCIEN_PRIX_SEUL.test(b) && MONTANT.test(blocs[i + 1] ?? ""))) {
    return true;
  }
  return lu
    .replace(/(: ?)?<\/(?:p|li|tr|h[1-6]|div|blockquote)>/gi, (_, deuxPoints) =>
      deuxPoints ? ": " : "\n",
    )
    .replace(/<[^<>]*>/g, " ")
    .replace(/ {2,}/g, " ")
    .split(FIN_DE_PHRASE_PRIX)
    .some((phrase) => ANCIEN_PRIX.test(phrase) && MONTANT.test(phrase));
}

/** Texte barré qui porte un nombre : un montant est affiché barré. */
const TEXTE_BARRE = /<(s|del|strike)\b[^<>]*>(?:(?!<\/\1>)[\s\S])*?\d/i;
/** « Prix barré » n'est visé qu'avec un montant dans la même phrase (sinon on en parle seulement). */
function prixBarreAffiche(texte: string): boolean {
  if (TEXTE_BARRE.test(texte)) return true;
  return sansBalisesPrix(texteLu(texte).replace(/&euro;|&#8364;|&#x20ac;/gi, "€"))
    .split(FIN_DE_PHRASE_PRIX)
    .some((p) => /prix\s+barr[ée]/i.test(p) && MONTANT.test(p));
}

const MOTIFS_MARQUE: ReadonlyArray<readonly [string, Pick<RegExp, "test">]> = [
  ["ville_siege", SIEGE_SEULE_ZONE],
  ["lien_appel", /(?:^|[\s"'(=]|\.[a-z]{2,})\/(?:(?:fr|en)\/)?appel(?![\p{L}-])/iu],
  ["calendly", /calendly/i],
  ["reservation_en_ligne", /r[ée]servez\s+en\s+ligne/i],
  ["avocat", /\bavocats?\b/i],
  ["frais_deplacement", /frais\s+de\s+(d[ée]placement|transport|h[ée]bergement|repas)/i],
  ["prix_barre", { test: (t: string) => prixBarreAffiche(t) || ancienPrixAffiche(t) }],
  // Promesse d'obtenir un marché public : verbe de réussite + objet direct (déterminant, adjectif
  // facultatifs) + marché public / appel d'offres. « Gagnez du temps sur vos appels d'offres »
  // ou une simple mention informative ne déclenchent pas.
  ["promesse_marche_public", PROMESSE_MARCHE_PUBLIC],
];

// Code « avocat » : la règle vise une prétendue relecture par un avocat, pas le NOM d'une source citée.
const LIEN_ENTIER = /(<a(?=[\s>])[^<>]*>)((?:(?!<a[\s>])[\s\S])*?)<\/a>/gi;
/** Lu sans accents. Dans la phrase du lien, un de ces mots maintient le refus. */
const PHRASE_DE_RELECTURE =
  /(?<![\p{L}])(?:relu|reli[rst]|relecture|valid|verifi|approuv|approbation|redig|redaction|certifi|controlee?s?\s+par)/iu;
/** Fin de phrase : ponctuation puis majuscule (hors abréviation), ou fin de bloc non annoncée par « : ». */
const FIN_DE_PHRASE =
  /(?<!(?<![\p{L}])(?:\p{Lu}|Me|MM|Mme|Dr|Pr|St|art|cf|p)\.)(?<=[.!?…])\s+(?=[\p{Lu}«"\uE000])|(?<![:\s])\s*<\/(?:p|li|h[1-6]|td|th|tr|div|ul|ol|table|blockquote)>/u;
const MARQUE_LIEN = "\uE000";
/** Dans un texte de lien : parler D'UN avocat (ou y envoyer) n'est pas nommer une source. */
const CONSEIL_DANS_LIEN =
  /(?<![\p{L}])(?:(?:un|une|votre|vos|notre|nos|mon|ton|son|leur|leurs|cet|chaque|quel|aucun)\s+avocats?(?![\p{L}])|consult|contact|demandez|appelez|faites\s+appel|saisissez)/iu;

/**
 * Le texte d'un lien vers une source peut-il être son nom ou son intitulé ? Non s'il n'est que le mot
 * « avocat », ni s'il conseille d'en voir un : le refus reste alors.
 */
function texteDeLienEstUnNom(ancre: string): boolean {
  const t = texteLu(ancre)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  return !/^\W*avocats?\W*$/i.test(t) && !CONSEIL_DANS_LIEN.test(t);
}

/**
 * Texte lu par le seul code « avocat » : l'adresse et le texte d'un lien vers une source du dossier
 * (adresse EXACTE, comme au contrôle des liens) sont neutralisés, sauf si la phrase du lien parle de
 * relecture ou de validation, ou si le texte du lien n'est pas un nom (`texteDeLienEstUnNom`). Un nom
 * écrit SANS lien n'est pas neutralisé : le code ne connaît que les adresses du dossier.
 */
function sansNomsDeSources(texte: string, adresses: ReadonlyArray<string>): string {
  const sources = new Set(adresses.filter((u) => /^https?:\/\//i.test(u)));
  const liens: Array<{ entier: string; neutre: string; lu: string }> = [];
  const marque = texte.replace(LIEN_ENTIER, (entier, ouvrante: string, ancre: string) => {
    const hrefs = hrefsDe(ouvrante);
    if (hrefs.length !== 1 || !sources.has(hrefs[0]!) || !texteDeLienEstUnNom(ancre)) return entier;
    const neutre = `${ouvrante.split(hrefs[0]!).join("")}source</a>`;
    liens.push({ entier, neutre, lu: ancre });
    return `${MARQUE_LIEN}${liens.length - 1}${MARQUE_LIEN}`;
  });
  if (liens.length === 0) return texte;
  const gardes = new Set<number>();
  for (const phrase of marque.split(FIN_DE_PHRASE)) {
    const dedans = [...phrase.matchAll(/\uE000(\d+)\uE000/g)].map((m) => Number(m[1]));
    if (dedans.length === 0) continue;
    const lisible = texteLu(phrase.replace(/\uE000(\d+)\uE000/g, (_, i) => liens[Number(i)]!.lu))
      .replace(/<[^>]*>/g, " ")
      .normalize("NFD")
      .replace(/\p{M}/gu, "");
    if (PHRASE_DE_RELECTURE.test(lisible)) for (const i of dedans) gardes.add(i);
  }
  return marque.replace(/\uE000(\d+)\uE000/g, (_, i) =>
    gardes.has(Number(i)) ? liens[Number(i)]!.entier : liens[Number(i)]!.neutre,
  );
}

/**
 * Nom EXACT d'un éditeur du dossier écrit sans lien (« Source : Village des Avocats ») : neutralisé,
 * sauf dans une phrase qui parle de relecture ou de validation.
 */
function sansEditeursDuDossier(texte: string, noms: ReadonlyArray<string>): string {
  const vises = noms.filter((n) => /avocat/i.test(n) && !/^\W*avocats?\W*$/i.test(n));
  if (vises.length === 0) return texte;
  return texte
    .split(FIN_DE_PHRASE)
    .map((phrase) => {
      if (PHRASE_DE_RELECTURE.test(phrase.normalize("NFD").replace(/\p{M}/gu, ""))) return phrase;
      return vises.reduce((p, nom) => p.split(nom).join("source"), phrase);
    })
    .join(" ");
}

/**
 * Détection déterministe (code, pas modèle) : rend les codes de règles de marque violées.
 * `adressesSources` : adresses du dossier de l'article ; ne change que le code « avocat ».
 */
export function verifierReglesMarque(
  texte: string,
  adressesSources?: ReadonlyArray<string>,
  nomsSources: ReadonlyArray<string> = [],
): string[] {
  const lu = texteLu(texte);
  const luAvocat = sansEditeursDuDossier(
    adressesSources ? sansNomsDeSources(texte, adressesSources) : texte,
    nomsSources,
  );
  const codes = MOTIFS_MARQUE.filter(([code, motif]) =>
    motif.test(code === "ville_siege" ? lu : code === "avocat" ? luAvocat : texte),
  ).map(([code]) => code);
  if (compterAppelsAction(texte) > CTA_MAX) codes.push("cta_multiple");
  return codes;
}

/** Un contenu ne porte qu'UN appel à l'action (décision de Will) ; le bloc du gabarit compte. */
const CTA_MAX = 1;

// Pages d'invitation à agir (contact, devis, rendez-vous, inscription, journée IA), segment exact,
// avec ou sans préfixe de langue. Un lien d'information (ressource, blog, formation) ne compte pas.
const CHEMINS_CTA = new Set([
  "contact",
  "demande-devis",
  "request-quote",
  "rendez-vous",
  "inscription",
  "journee-ia",
]);
const HOTES_SITE = new Set(["axion-ia.com", "www.axion-ia.com"]);

export function estLienAppelAction(href: string): boolean {
  const h = href.trim().toLowerCase();
  if (/^(?:mailto|tel):/.test(h)) return true;
  const m = /^https?:\/\/([^/?#]*)/.exec(h);
  if (m && !HOTES_SITE.has(m[1] ?? "")) return false;
  const chemin = h.replace(/^https?:\/\/[^/?#]*/, "").split(/[?#]/)[0] ?? "";
  const segments = chemin.split("/").filter(Boolean);
  if (segments[0] === "fr" || segments[0] === "en") segments.shift();
  return segments.length === 1 && CHEMINS_CTA.has(segments[0]!);
}

/** Nombre de liens (ou boutons) d'invitation à agir dans un fragment HTML. */
export function compterAppelsAction(html: string): number {
  const liens = hrefsDe(html).filter(estLienAppelAction).length;
  return liens + (html.match(/<button(?=[\s/>])/gi)?.length ?? 0);
}

/**
 * Lien interdit dans un contenu : schéma non http(s) (javascript:, data:), lien « protocole relatif »
 * (//hôte), ou chemin passant par /appel (page de réservation), quelle que soit la forme
 * (absolu, relatif, port, encodage).
 */
export function hrefInterdit(href: string): boolean {
  let h = href.trim();
  try {
    h = decodeURIComponent(h);
  } catch {
    return true;
  }
  h = h.toLowerCase().replace(/\\/g, "/");
  if (h.startsWith("//")) return true;
  if (/^[a-z][a-z0-9+.-]*:/.test(h) && !/^https?:/.test(h)) return true;
  const chemin = h.replace(/^https?:\/\/[^/?#]*/, "").split(/[?#]/)[0] ?? "";
  return chemin.split("/").some((seg) => seg === "appel") || /calendly/.test(h);
}

/**
 * Même résultat que `replace(/<[^>]*>/g, " ")`, en temps linéaire : après le dernier « > » rien ne
 * peut correspondre, et chaque « < » y coûterait une lecture jusqu'à la fin.
 */
export const otees = (html: string): string => {
  const fin = html.lastIndexOf(">") + 1;
  return html.slice(0, fin).replace(/<[^>]*>/g, " ") + html.slice(fin);
};

/** De vraies balises seulement : « <412 € > » et le contenu d'un commentaire restent lus. */
const VRAIE_BALISE = /<\/?[a-z][^<>]*>/gi;

/** Texte affiché de la réponse directe et de la FAQ (le corps HTML garde `sansBalises`). */
export const texteAffiche = (brut: string): string =>
  brut
    .replace(/<!--(?:apport:[A-D]|\/apport)-->/g, "")
    .replace(VRAIE_BALISE, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const horsCommentaires = (html: string): string =>
  html
    .split("<!--")
    .map((bout, i) => {
      if (i === 0) return bout;
      const fin = bout.indexOf("-->");
      return fin < 0 ? "" : bout.slice(fin + 3);
    })
    .join("");

/** Adresses des liens qui ont un texte visible : les seuls qui sourcent un chiffre hors bloc. */
export const liensVisibles = (html: string): string[] =>
  horsCommentaires(html)
    .split(/(?=<a[\s/>])/i)
    .flatMap((bout) => {
      const ouvrante = /^<a[^<>]*>/i.exec(bout)?.[0];
      const fin = bout.search(/<\/a\s*>/i);
      if (ouvrante === undefined || fin < 0) return [];
      const vu = texteAffiche(bout.slice(ouvrante.length, fin)).replace(/&#?[a-z0-9]+;/gi, "");
      return /[\p{L}\p{N}]/u.test(vu) ? hrefsDe(ouvrante) : [];
    });

/** Tous les href d'un fragment HTML (guillemets doubles, simples ou absents). */
export function hrefsDe(html: string): string[] {
  const sortie: string[] = [];
  const blanc = /[\t\n\f\r ]/;
  // Durée bornée : une position déjà lue par une balise précédente n'est pas relue (son issue est
  // connue et ses liens sont déjà dans la sortie), et la fin d'une valeur sans guillemets est gardée.
  const lues = new Map<number, boolean>();
  let debutValeur = 0;
  let finValeur = -1;
  for (const m of html.matchAll(/<a(?=[\s/>])/gi)) {
    let i = (m.index ?? 0) + 2;
    let fermee = false;
    const parcourues: number[] = [];
    while (i < html.length) {
      while (i < html.length && (blanc.test(html[i]!) || html[i] === "/")) i++;
      if (html[i] === ">") {
        fermee = true;
        break;
      }
      const dejaLue = lues.get(i);
      if (dejaLue !== undefined) {
        fermee = dejaLue;
        break;
      }
      parcourues.push(i);
      // Nom d'attribut (HTML5 : jusqu'à un blanc, « / », « > » ou « = »).
      let nom = "";
      while (i < html.length && !blanc.test(html[i]!) && !"/>=".includes(html[i]!))
        nom += html[i++];
      while (i < html.length && blanc.test(html[i]!)) i++;
      let valeur = "";
      if (html[i] === "=") {
        i++;
        while (i < html.length && blanc.test(html[i]!)) i++;
        const q = html[i];
        if (q === '"' || q === "'") {
          const fin = html.indexOf(q, i + 1);
          if (fin < 0) break;
          valeur = html.slice(i + 1, fin);
          i = fin + 1;
        } else {
          // Sans guillemets : jusqu'à un blanc ou « > » ; « " ' = ` » font partie de la valeur.
          if (i < debutValeur || i > finValeur) {
            debutValeur = i;
            finValeur = i;
            while (
              finValeur < html.length &&
              !blanc.test(html[finValeur]!) &&
              html[finValeur] !== ">"
            )
              finValeur++;
          }
          valeur = html.slice(i, finValeur);
          i = finValeur;
        }
      }
      if (nom.toLowerCase() === "href") sortie.push(valeur.trim());
    }
    for (const position of parcourues) lues.set(position, fermee);
    // Balise jamais fermée : un navigateur la fermerait sur un « > » ultérieur. Échec fermé.
    if (!fermee) sortie.push("#balise-illisible");
  }
  return sortie;
}

/**
 * Une correction ne peut être appliquée par la réécriture ciblée que si elle vise une section
 * numérotée, la réponse directe ou la FAQ. Une correction « global » (ordre du plan, longueur…)
 * n'est pas réécrivable : l'orchestration abandonne tout de suite au lieu de brûler les réécritures.
 */
export function peutSeReecrire(c: Correction): boolean {
  return c.section !== "global" || estGlobaleReecrivable(c);
}

/**
 * C37b : deux défauts « global » SONT réécrivables, car le rédacteur sait les corriger en reprenant les
 * sections du corps : la longueur hors fourchette (étoffer ou resserrer) et l'appel à l'action multiple
 * (retirer les appels en trop). Les autres (ordre du plan…) restent à relire par un humain.
 */
export function estGlobaleReecrivable(c: Correction): boolean {
  if (c.section !== "global") return false;
  return (
    c.probleme === "longueur_hors_fourchette" || (c.probleme === "regle_de_marque" && estCtaSeul(c))
  );
}

/**
 * Défauts GRAVES : jamais relâchés (chiffre ou fait non sourcé, prix ou promesse inventés, HTML interdit,
 * texte caché, lien inventé, « relu par » sans relecture, question inventée). Ils gardent le refus.
 */
export const PROBLEMES_GRAVES: ReadonlySet<string> = CODES_FOND;

/** `regle_de_marque` : seul « cta_multiple » (un appel à l'action en trop) est un défaut de style non grave. */
function estCtaSeul(c: Correction): boolean {
  return /^Retirer : cta_multiple(?![\w,])/.test(c.attendu);
}

/**
 * C37e : vrai si l'article ne porte d'appel à l'action ni dans une section (à partir du premier H2), ni dans
 * la réponse directe, ni dans la FAQ : le seul appel éventuel est dans l'introduction, que la réécriture
 * ciblée ne vise pas.
 */
export function ctaSeulementDansIntroduction(a: {
  readonly directAnswer: string;
  readonly bodyHtml: string;
  readonly faq: ReadonlyArray<{ readonly answer: string }>;
}): boolean {
  const i = a.bodyHtml.search(/<h2[\s>]/i);
  const sections = i < 0 ? "" : a.bodyHtml.slice(i);
  return (
    compterAppelsAction(sections) === 0 &&
    compterAppelsAction(a.directAnswer) === 0 &&
    a.faq.every((f) => compterAppelsAction(f.answer) === 0)
  );
}

export function estCorrectionGrave(c: Correction, demandeur?: string): boolean {
  // C44 : une correction demandée par la porte ne l'est plus que pour un critère de FOND (ou une note
  // sous 70) : elle compte comme une réécriture de fond, jamais comme un lot de forme gratuit. Sans cela,
  // le lot serait renvoyé en avertissement sans réécriture et la porte redemanderait la même chose.
  if (demandeur === "verificateur" || demandeur === "porte") return true;
  if (c.probleme === "regle_de_marque") return !estCtaSeul(c);
  return PROBLEMES_GRAVES.has(c.probleme);
}

/** Lot purement de forme : AUCUNE correction grave. C'est lui qui compte sur le plafond de forme. */
export function estLotDeForme(corrections: ReadonlyArray<Correction>, demandeur?: string): boolean {
  return corrections.length > 0 && corrections.every((c) => !estCorrectionGrave(c, demandeur));
}

/**
 * Tri des corrections avant une réécriture ciblée (lot porte) :
 *  - une correction grave reste « à appliquer » (inchangé : refus si globale ou plafond atteint) ;
 *  - une correction non grave GLOBALE (longueur hors fourchette, ordre du plan, appel à l'action…)
 *    n'est pas réécrivable par section : elle devient un avertissement, listé pour la relecture ;
 *  - une correction non grave, plafond de réécritures atteint : idem, jamais un abandon.
 */
export function trierCorrections(
  corrections: ReadonlyArray<Correction>,
  options: {
    readonly plafondAtteint: boolean;
    /** Plafond de réécritures de FORME atteint : une correction non grave va en relecture. */
    readonly plafondFormeAtteint?: boolean;
    readonly demandeur?: string;
    /** C37e : l'appel à l'action n'est que dans l'introduction (aucune section, réponse directe, FAQ). */
    readonly ctaSeulementIntro?: boolean;
  },
): { aAppliquer: Correction[]; aRelire: Correction[] } {
  const aAppliquer: Correction[] = [];
  const aRelire: Correction[] = [];
  const unGrave = corrections.some((c) => estCorrectionGrave(c, options.demandeur));
  for (const c of corrections) {
    if (estCorrectionGrave(c, options.demandeur)) aAppliquer.push(c);
    // Avec un défaut grave, on ne réécrit que lui : longueur et appel multiple vont à la relecture.
    else if (
      !peutSeReecrire(c) ||
      options.plafondAtteint ||
      options.plafondFormeAtteint === true ||
      (unGrave && estGlobaleReecrivable(c)) ||
      // C37e : un appel à l'action seulement dans l'introduction ne se réécrit pas : relecture, sans compter.
      (options.ctaSeulementIntro === true && estCtaSeul(c))
    )
      aRelire.push(c);
    else aAppliquer.push(c);
  }
  return { aAppliquer, aRelire };
}
