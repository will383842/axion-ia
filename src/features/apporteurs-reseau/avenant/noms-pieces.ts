/**
 * Noms des trois pièces jointes à l'e-mail « Votre acceptation est enregistrée ».
 *
 * Module PUR (aucun import serveur) : il est partagé par l'assemblage des pièces (`pieces.ts`) et
 * par l'historique des e-mails de la console (composant client), qui retrouve la pièce par son nom.
 */

export const NOM_AVENANT_JOINT = "Avenant-contrat-apporteur-Axion-IA.pdf";
export const NOM_CONTRAT_2_8_JOINT = "Contrat-apporteur-Axion-IA-version-2.8.pdf";
/** Avenant n° 2 (préparé, non activé) : le contrat 2.11 joint. */
export const NOM_CONTRAT_2_11_JOINT = "Contrat-apporteur-Axion-IA-version-2.11.pdf";
export const NOM_PREUVE_JOINTE = "Preuve-acceptation-avenant-Axion-IA.pdf";
/** Avenant n° 2 : noms DISTINCTS de ceux du n° 1 (jamais une pièce du n° 1 remplacée par celle du n° 2). */
export const NOM_AVENANT_2_JOINT = "Avenant-2-contrat-apporteur-Axion-IA.pdf";
export const NOM_PREUVE_2_JOINTE = "Preuve-acceptation-avenant-2-Axion-IA.pdf";
/** Avenant n° 3 : noms distincts des n° 1 et n° 2. */
export const NOM_AVENANT_3_JOINT = "Avenant-3-contrat-apporteur-Axion-IA.pdf";
export const NOM_CONTRAT_2_12_JOINT = "Contrat-apporteur-Axion-IA-version-2.12.pdf";
export const NOM_PREUVE_3_JOINTE = "Preuve-acceptation-avenant-3-Axion-IA.pdf";

export const NOM_AVENANT_4_JOINT = "Avenant-4-contrat-apporteur-Axion-IA.pdf";
export const NOM_CONTRAT_2_13_JOINT = "Contrat-apporteur-Axion-IA-version-2.13.pdf";
export const NOM_PREUVE_4_JOINTE = "Preuve-acceptation-avenant-4-Axion-IA.pdf";

/** Avenant n° 4 : nom PROPRE, pour que la console ouvre la version acceptée et non la fiche courante. */
export const NOM_FICHE_4_JOINTE = "Fiche-des-commissions-avenant-4-Axion-IA.com.pdf";

/** Le numéro d'avenant de chaque version cible connue. Une version absente d'ici n'a ni pièce, ni titre, ni clé. */
export const NUMERO_PAR_VERSION_CIBLE: Readonly<Record<string, 1 | 2 | 3 | 4>> = Object.freeze({
  "2.8": 1,
  "2.11": 2,
  "2.12": 3,
  "2.13": 4,
});

/** Le numéro d'avenant d'une version cible ; version inconnue : erreur, jamais « 2.8 » par défaut. */
export function numeroDeVersionCible(versionCible: string): 1 | 2 | 3 | 4 {
  const numero = Object.hasOwn(NUMERO_PAR_VERSION_CIBLE, versionCible)
    ? NUMERO_PAR_VERSION_CIBLE[versionCible]
    : undefined;
  if (numero === undefined) throw new Error("Version d'avenant inconnue");
  return numero;
}

/** Les trois noms de pièces d'une ligne, par version cible. Version inconnue : erreur. */
export function nomsDesPieces(versionCible: string): {
  avenant: string;
  contrat: string;
  preuve: string;
} {
  return {
    1: { avenant: NOM_AVENANT_JOINT, contrat: NOM_CONTRAT_2_8_JOINT, preuve: NOM_PREUVE_JOINTE },
    2: {
      avenant: NOM_AVENANT_2_JOINT,
      contrat: NOM_CONTRAT_2_11_JOINT,
      preuve: NOM_PREUVE_2_JOINTE,
    },
    3: {
      avenant: NOM_AVENANT_3_JOINT,
      contrat: NOM_CONTRAT_2_12_JOINT,
      preuve: NOM_PREUVE_3_JOINTE,
    },
    4: {
      avenant: NOM_AVENANT_4_JOINT,
      contrat: NOM_CONTRAT_2_13_JOINT,
      preuve: NOM_PREUVE_4_JOINTE,
    },
  }[numeroDeVersionCible(versionCible)];
}

/** Valeur de `?quel=` de la route `avenant/pdf`, par nom de pièce. */
export const PIECE_AVENANT_PAR_NOM: Readonly<Record<string, PieceAvenant>> = {
  [NOM_AVENANT_JOINT]: "avenant",
  [NOM_CONTRAT_2_8_JOINT]: "contrat",
  [NOM_PREUVE_JOINTE]: "preuve",
  [NOM_AVENANT_2_JOINT]: "avenant",
  [NOM_CONTRAT_2_11_JOINT]: "contrat",
  [NOM_PREUVE_2_JOINTE]: "preuve",
  [NOM_AVENANT_3_JOINT]: "avenant",
  [NOM_CONTRAT_2_12_JOINT]: "contrat",
  [NOM_PREUVE_3_JOINTE]: "preuve",
  [NOM_AVENANT_4_JOINT]: "avenant",
  [NOM_CONTRAT_2_13_JOINT]: "contrat",
  [NOM_PREUVE_4_JOINTE]: "preuve",
  [NOM_FICHE_4_JOINTE]: "fiche",
};

export type PieceAvenant = "avenant" | "contrat" | "preuve" | "fiche";

/**
 * Clé déterministe du PDF du contrat accepté (l'empreinte est dans le nom). Avenant n° 2 : `contrat-2.11-…`, n° 3 :
 * `contrat-2.12-…`, n° 4 : `contrat-2.13-…`, jamais la clé du contrat 2.8 du n° 1. Sans version : la clé 2.8 du n° 1.
 * Version inconnue : erreur.
 */
export function cleContratAvenant(
  apporteurId: string,
  texteContratSha256: string,
  versionCible?: string,
): string {
  const v = versionCible ?? "2.8";
  numeroDeVersionCible(v);
  return `apporteurs/${apporteurId}/contrat-${v}-${texteContratSha256.slice(0, 16)}.pdf`;
}

/**
 * Clé du PDF du contrat REMPLI au nom de l'apporteur (avenants n° 2, 3 et 4 : contrat sans champ `{{…}}`). L'empreinte
 * du texte rempli est dans le nom : une nouvelle acceptation (autre date) ne retombe jamais sur un ancien PDF.
 */
export function cleContratRempliAvenant(
  apporteurId: string,
  contratRempliSha256: string,
  versionCible: string = "2.11",
): string {
  // Le n° 1 (2.8) n'a pas de contrat rempli.
  if (numeroDeVersionCible(versionCible) === 1) throw new Error("Pas de contrat rempli en 2.8");
  const v = versionCible;
  return `apporteurs/${apporteurId}/contrat-${v}-rempli-${contratRempliSha256.slice(0, 16)}.pdf`;
}

/**
 * La clé du PDF du contrat joint d'une ligne : le contrat rempli si la preuve en porte un (texte et empreinte figés au
 * clic), sinon la clé d'avant (contrat tel que déployé). Module PUR : partagé par les pièces, la console et « Mes
 * documents ».
 */
export function cleContratDeLaLigne(
  apporteurId: string,
  ligne: { texteContratSha256: string; versionCible: string; preuve?: unknown },
): string {
  const p = ligne.preuve;
  const sha =
    typeof p === "object" && p !== null
      ? (p as { contratRempliSha256?: unknown }).contratRempliSha256
      : undefined;
  return typeof sha === "string" && sha.length > 0 && numeroDeVersionCible(ligne.versionCible) !== 1
    ? cleContratRempliAvenant(apporteurId, sha, ligne.versionCible)
    : cleContratAvenant(apporteurId, ligne.texteContratSha256, ligne.versionCible);
}
