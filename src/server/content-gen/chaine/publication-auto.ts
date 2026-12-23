/**
 * Publication automatique PAR TYPE de contenu (C16, § 5 de
 * `CONCEPTION-CHAINE-EDITORIALE-IA.md`).
 *
 * Module PUR : aucune base, aucune horloge, aucun réseau. Les fonctions de décision ne
 * lisent que leurs entrées ; les rares E/S (état de l'interrupteur, enregistrement d'un
 * retour en relecture) sont INJECTÉES par l'appelant.
 *
 * Règles :
 *  - ÉTEINT par défaut : sans `activeParWill` (interrupteur propre au type, allumé
 *    explicitement dans la console), tout contenu sorti de la porte part en file de
 *    relecture humaine, comme aujourd'hui ;
 *  - l'automatique exige TOUTES les conditions du § 5 : 50 contenus relus par un humain,
 *    borne basse de Wilson (95 %) de l'accord ≥ 85 %, au moins un abandon relu, activation
 *    explicite, indicateurs de la porte verts sur la dernière cohorte à 28 jours ;
 *  - même à l'automatique : un sujet touchant réglementation ou financement, et un contenu
 *    tiré au sort dans l'échantillon (tirage < 0,1), restent relus par un humain ;
 *  - si l'accord humain retombe sous 80 % sur 20 contenus, le type repasse en relecture et
 *    la raison est enregistrée.
 */

import { estTypeBlogAuto } from "../quality/publication-auto-blog";

/** Clé `ContentGenConfig` : `{ [type]: { actif: boolean, motif?, depuis? } }`. */
export const CLE_PUBLICATION_AUTO = "publication_auto_par_type";

/** (a) Nombre minimal de contenus du type relus par un humain. */
export const MIN_RELUS_HUMAINS = 50;
/** (b) Borne basse de Wilson (95 %) minimale de l'accord humain. */
export const SEUIL_WILSON = 0.85;
/** (c) Nombre minimal d'abandons relus (mesure des faux refus, pas seulement la précision). */
export const MIN_ABANDONS_RELUS = 1;
/** Échantillon aléatoire de relecture AVANT publication : 10 % (jamais 0 %). */
export const TAUX_ECHANTILLON = 0.1;
/** Une chute de l'accord sous 80 % sur 20 contenus rebascule le type en relecture. */
export const SEUIL_BASCULE = 0.8;
export const MIN_RELUS_BASCULE = 20;

/** Quantile 97,5 % de la loi normale centrée réduite (borne basse à 95 % bilatéral). */
const Z_95 = 1.959963984540054;

/**
 * Borne basse de l'intervalle de Wilson à 95 % pour `accords` succès sur `relus` essais.
 * `relus <= 0` rend 0 : sans relecture humaine, aucun accord ne peut être affirmé.
 */
export function borneBasseWilson(accords: number, relus: number, z: number = Z_95): number {
  if (!Number.isFinite(accords) || !Number.isFinite(relus) || relus <= 0) return 0;
  // Donnée incohérente : jamais traitée comme un accord parfait.
  if (accords < 0 || accords > relus) return 0;
  const n = Math.max(0, relus);
  const p = Math.min(Math.max(accords / n, 0), 1);
  const z2 = z * z;
  const centre = p + z2 / (2 * n);
  const marge = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  const borne = (centre - marge) / (1 + z2 / n);
  return Math.min(Math.max(borne, 0), 1);
}

/** État d'un type dans le réglage : `actif = true` seulement si Will l'a allumé. */
export interface EtatPublicationType {
  readonly actif: boolean;
  readonly motif?: string;
  readonly depuis?: string;
}

export type ConfigPublicationAuto = Readonly<Record<string, EtatPublicationType>>;

/**
 * Lit le réglage brut. Toute forme inattendue (valeur scalaire, `actif` non booléen, tableau)
 * vaut « relecture » : un interrupteur de publication automatique tombe du côté sûr.
 */
export function lireEtatPublicationType(brut: unknown): EtatPublicationType {
  if (typeof brut === "object" && brut !== null && !Array.isArray(brut)) {
    const valeur = brut as { actif?: unknown; motif?: unknown; depuis?: unknown };
    if (typeof valeur.actif === "boolean") {
      return {
        actif: valeur.actif,
        ...(typeof valeur.motif === "string" ? { motif: valeur.motif } : {}),
        ...(typeof valeur.depuis === "string" ? { depuis: valeur.depuis } : {}),
      };
    }
  }
  return { actif: false };
}

/** Lit le réglage complet ; les types absents ne figurent pas dans la carte (donc éteints). */
export function lireConfigPublicationAuto(brut: unknown): ConfigPublicationAuto {
  if (typeof brut !== "object" || brut === null || Array.isArray(brut)) return {};
  const config: Record<string, EtatPublicationType> = {};
  for (const [type, valeur] of Object.entries(brut)) {
    config[type] = lireEtatPublicationType(valeur);
  }
  return config;
}

/** Interrupteur EFFECTIF du type : seul un `actif: true` explicite l'allume. */
export function interrupteurTypeActif(brut: unknown, type: string): boolean {
  return lireConfigPublicationAuto(brut)[type]?.actif === true;
}

/** Lecture de l'interrupteur depuis la table de réglages, I/O injectée. Panne = éteint. */
export async function lireInterrupteursPublicationAuto(
  lireConfig: (cle: string) => Promise<unknown>,
): Promise<ConfigPublicationAuto> {
  try {
    return lireConfigPublicationAuto(await lireConfig(CLE_PUBLICATION_AUTO));
  } catch {
    // Fail-safe : une lecture impossible n'allume jamais la publication automatique.
    return {};
  }
}

/**
 * C44 lot 2, décision R7 : les articles du BLOG ne sont plus soumis aux conditions (a) à (c) et aux
 * indicateurs de la porte (50 relectures humaines, Wilson, abandon relu). Réseaux sociaux et e-mails les
 * gardent. L'interrupteur, le sujet sensible et l'échantillon restent. Même liste que le worker de publication.
 */
export function estTypeBlogSansVerrouRelectures(type: string): boolean {
  return estTypeBlogAuto(type);
}

export interface EntreePublicationAuto {
  /** `ContentGenJob.contentType`, ex. « blog_article ». */
  readonly type: string;
  readonly relusHumains: number;
  readonly accords: number;
  readonly abandonsRelus: number;
  /** Interrupteur du type, allumé explicitement par Will dans la console. */
  readonly activeParWill: boolean;
  /** Indicateurs de la porte verts sur la dernière cohorte arrivée à 28 jours (§ 10.2). */
  readonly indicateursPorteVerts: boolean;
  /** Réglementation ou financement : relecture humaine TOUJOURS, même à l'automatique. */
  readonly sujetSensible: boolean;
  /** Tirage uniforme [0, 1) pour l'échantillon de relecture avant publication. */
  readonly tirage: number;
  /** Article test du plan 2027 (marque `essaiPlan2027`) : jamais automatique (C24). */
  readonly essai?: boolean;
}

export interface ResultatPublicationAuto {
  readonly auto: boolean;
  /** Raisons du refus de l'automatique (vide quand `auto` est vrai). */
  readonly raisons: string[];
}

/**
 * Décide si un contenu de ce type peut être publié sans relecture humaine. Toutes les
 * conditions du § 5 sont requises ; le sujet sensible et l'échantillon restent des
 * relectures humaines même quand elles sont réunies.
 */
export function evaluerPublicationAuto(e: EntreePublicationAuto): ResultatPublicationAuto {
  const raisons: string[] = [];

  // Garde C24 : l'article test reste un brouillon, quels que soient l'accord, le tirage et les interrupteurs.
  if (e.essai === true) {
    return { auto: false, raisons: ["article test du plan 2027 : brouillon, jamais automatique"] };
  }

  const blog = estTypeBlogSansVerrouRelectures(e.type);
  if (!blog && (!Number.isFinite(e.relusHumains) || e.relusHumains < MIN_RELUS_HUMAINS)) {
    raisons.push(`moins de ${MIN_RELUS_HUMAINS} contenus relus par un humain (${e.relusHumains})`);
  }
  const borne = borneBasseWilson(e.accords, e.relusHumains);
  if (!blog && borne < SEUIL_WILSON) {
    raisons.push(
      `borne basse de Wilson à 95 % trop faible (${(borne * 100).toFixed(1)} % < ${(
        SEUIL_WILSON * 100
      ).toFixed(0)} %)`,
    );
  }
  if (!blog && (!Number.isFinite(e.abandonsRelus) || e.abandonsRelus < MIN_ABANDONS_RELUS)) {
    raisons.push("aucun abandon relu : les faux refus ne sont pas mesurés");
  }
  if (!e.activeParWill) raisons.push("interrupteur du type éteint (activation non décidée)");
  if (!blog && !e.indicateursPorteVerts) raisons.push("indicateurs de la porte non verts");

  if (raisons.length > 0) return { auto: false, raisons };

  // Conditions d'automatique réunies : les garde-fous de relecture s'appliquent quand même.
  if (e.sujetSensible) {
    raisons.push("sujet sensible (réglementation ou financement) : relecture humaine obligatoire");
  }
  // Tirage invalide (NaN, absent) : dans le doute, relecture humaine.
  if (!(Number.isFinite(e.tirage) && e.tirage >= TAUX_ECHANTILLON)) {
    raisons.push("échantillon tiré au sort avant publication : relecture humaine");
  }

  return { auto: raisons.length === 0, raisons };
}

export type DestinationPublication = "automatique" | "relecture_humaine";

export interface EntreeRoutePublication extends EntreePublicationAuto {
  /** Réglage brut de `CLE_PUBLICATION_AUTO`, lu au moment de router le contenu. */
  readonly config: unknown;
}

/**
 * Route un contenu sorti de la porte. L'interrupteur du type est relu ici : absent ou
 * illisible, il est éteint et le contenu part en relecture, sans aucun changement de
 * comportement par rapport à aujourd'hui.
 */
export function routerPublicationAuto(e: EntreeRoutePublication): {
  readonly destination: DestinationPublication;
  readonly raisons: string[];
} {
  const activeParWill = e.activeParWill && interrupteurTypeActif(e.config, e.type);
  const decision = evaluerPublicationAuto({ ...e, activeParWill });
  return {
    destination: decision.auto ? "automatique" : "relecture_humaine",
    raisons: decision.raisons,
  };
}

export interface EntreeBasculeRelecture {
  readonly type: string;
  readonly accords: number;
  readonly relusHumains: number;
}

export interface IoBasculeRelecture {
  /** Interrupteur courant du type (lu dans la table de réglages). */
  readonly lireInterrupteur: (type: string) => Promise<boolean>;
  /** Repasse le type en relecture et enregistre la raison. */
  readonly enregistrerRelecture: (type: string, raison: string) => Promise<unknown>;
}

export interface ResultatBasculeRelecture {
  readonly bascule: boolean;
  readonly raison: string | null;
}

/**
 * Bascule automatique vers la relecture (§ 5) : si le type est à l'automatique et que
 * l'accord humain est retombé sous 80 % sur au moins 20 contenus, l'interrupteur est
 * repassé à « relecture » et la raison est enregistrée. Un échantillon plus petit ne
 * déclenche rien : il ne permet pas d'affirmer une chute.
 */
export async function verifierBasculeRelecture(
  entree: EntreeBasculeRelecture,
  io: IoBasculeRelecture,
): Promise<ResultatBasculeRelecture> {
  if (!(await io.lireInterrupteur(entree.type))) return { bascule: false, raison: null };
  if (
    !Number.isFinite(entree.relusHumains) ||
    entree.relusHumains < MIN_RELUS_BASCULE ||
    !Number.isFinite(entree.accords)
  ) {
    return { bascule: false, raison: null };
  }
  const taux = entree.accords / entree.relusHumains;
  if (taux >= SEUIL_BASCULE) return { bascule: false, raison: null };

  const pourcent = Math.round(taux * 1000) / 10;
  const raison =
    `Accord humain à ${pourcent} % sur ${entree.relusHumains} contenus : ` +
    `sous le seuil de ${Math.round(SEUIL_BASCULE * 100)} %, retour en relecture.`;
  await io.enregistrerRelecture(entree.type, raison);
  return { bascule: true, raison };
}
