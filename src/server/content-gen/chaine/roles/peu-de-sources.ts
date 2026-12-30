/**
 * Peu de sources n'arrête plus un article : 3 sources restent l'OBJECTIF, l'article s'écrit avec les
 * faits retenus. Ce module (pur) dit ce qui manque, donne la consigne au rédacteur et repère le sujet
 * qui repose sur la loi. Le contrôle de chaque fait (`collecteur-faits.ts`) ne change pas.
 */

import { hoteDeSource } from "./domaines-reference";

export const SOURCES_DISTINCTES_MIN = 3;
export const AGE_MAX_SOURCE_SENSIBLE_MOIS = 18;
/** Avertissement de FORME : noté, il n'impose pas la relecture et ne bloque pas la publication. */
export const CODE_PEU_DE_SOURCES = "peu_de_sources";
/** Doute de FOND : sujet de loi ou de réglementation sans aucun fait retenu. */
export const CODE_REGLEMENTATION_SANS_SOURCE = "reglementation_sans_source";
/** Doute de FOND : dossier VIDE, les affirmations sans chiffre ne partent jamais seules. */
export const CODE_DOSSIER_SANS_SOURCE = "dossier_sans_source";

interface FaitLu {
  readonly url: string;
  readonly datePublication: string;
}

export function ageEnMois(date: Date, maintenant: Date): number {
  return (
    (maintenant.getUTCFullYear() - date.getUTCFullYear()) * 12 +
    (maintenant.getUTCMonth() - date.getUTCMonth())
  );
}

/** Site qui compte comme une source distincte. */
export function sourceDe(url: string): string {
  let hote = url;
  try {
    hote = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    // Adresse illisible : elle compte pour elle-même.
  }
  return hoteDeSource(hote);
}

export function nombreDeSources(faits: ReadonlyArray<{ readonly url: string }>): number {
  return new Set(faits.map((f) => sourceDe(f.url))).size;
}

/** Avertissement lisible, ou `null` si le dossier tient l'objectif. */
export function avertissementSources(
  faits: ReadonlyArray<FaitLu>,
  sujetSensible: boolean,
  maintenant: Date,
): string | null {
  const n = nombreDeSources(faits);
  const parties: string[] = [];
  if (n < SOURCES_DISTINCTES_MIN) {
    parties.push(
      `Peu de sources : ${n} source(s) distincte(s) retenue(s), objectif ${SOURCES_DISTINCTES_MIN}.`,
    );
  }
  const recente = faits.some(
    (f) => ageEnMois(new Date(f.datePublication), maintenant) <= AGE_MAX_SOURCE_SENSIBLE_MOIS,
  );
  if (sujetSensible && !recente) {
    parties.push(
      `Aucune source de moins de ${AGE_MAX_SOURCE_SENSIBLE_MOIS} mois pour un sujet d'IA ou de réglementation.`,
    );
  }
  return parties.length > 0 ? parties.join(" ") : null;
}

/** Consigne au rédacteur quand le dossier est sous l'objectif ; `null` sinon. */
export function consigneDossierMince(
  faits: ReadonlyArray<{ readonly url: string }>,
): string | null {
  if (nombreDeSources(faits) >= SOURCES_DISTINCTES_MIN) return null;
  return [
    faits.length === 0
      ? "DOSSIER DE PREUVES VIDE."
      : "DOSSIER DE PREUVES MINCE : il contient tout ce que tu peux affirmer.",
    "Aucun chiffre, aucune statistique, aucune étude, aucune règle de droit affirmée hors du dossier.",
    "Écris avec des explications, des méthodes et des exemples annoncés comme des exemples.",
  ].join(" ");
}

/**
 * Sujet qui repose sur la loi ou une réglementation (lu sur le titre et le mot-clé seulement).
 * Motifs SANS accents : le texte est désaccentué avant la lecture. « aide » seul (verbe, « aide à la
 * décision ») n'est pas détecté : il faut « subvention », « aides publiques » ou « les aides ».
 */
const MOTIFS_REGLEMENTAIRES = new RegExp(
  `(?<![\\p{L}\\d])(${[
    "lois?|decrets?|ordonnances?|directives?|reglements?|reglementa\\p{L}*|legislation",
    "legal\\p{L}*|juridiques?|obligations?|obligatoires?|interdit\\p{L}*|sanctions?|amendes?",
    "conformite|rgpd|cnil|ai[- ]act|ia[- ]act|code du travail",
    "tva|t\\.v\\.a|impots?|fiscal\\p{L}*|fiscaux|urssaf|cotisations?",
    "durees? du travail|licenci\\p{L}*|contrats? de travail|arrets? (?:maladie|de travail)",
    "donnees? (?:personnelles?|a caractere personnel)|documents? uniques?|duerp",
    "subventions?|aides? (?:publiques?|financieres?|regionales?|europeennes?|de l'etat|d'etat)",
    "(?:les|des|aux|quelles|ces|nos|vos) aides(?!-| a domicile)",
    "facturation electronique|factures? electroniques?",
    "video[- ]?surveillance|sante et (?:la )?securite au travail",
  ].join("|")})(?![\\p{L}\\d])`,
  "u",
);

export function sujetReglementaire(...textes: ReadonlyArray<string | null | undefined>): boolean {
  const lu = textes
    .filter(Boolean)
    .join(" \n ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/’/g, "'");
  return MOTIFS_REGLEMENTAIRES.test(lu);
}
