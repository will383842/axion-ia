/**
 * LA version du contrat que fait signer le dossier en ligne d'un apporteur (signature directe du contrat 2.11).
 *
 * Une seule règle, lue côté serveur par l'écran de signature, l'aperçu PDF et la signature elle-même :
 *   · interrupteur `APPORTEURS_CONTRAT_2_11` éteint → la version en service (2.9), exactement comme avant ;
 *   · allumé, aucune signature antérieure → 2.11, ou 2.12 si `APPORTEURS_CONTRAT_2_12` est allumé ;
 *   · allumé, aucune signature antérieure et `APPORTEURS_CONTRAT_2_13` allumé → 2.13 (avant la 2.12) ;
 *   · allumé, signature antérieure en 2.13 → 2.13 (quel que soit l'interrupteur 2.13) ;
 *   · allumé, signature antérieure en 2.12 → 2.12 (quel que soit l'interrupteur 2.12) ;
 *   · allumé, signature antérieure en 2.11 → 2.11 ;
 *   · allumé, signature antérieure plus ancienne (dossier 2.9 renvoyé « à compléter ») → la version en service :
 *     un contrat déjà signé garde sa version.
 *
 * Module pur (aucune base, aucun `server-only`) : la lecture est dans `version-a-signer-lecture.ts`.
 * Jamais importé par un composant client (le texte du contrat y est chargé).
 */
import { CONTRAT_V2_11_MARKDOWN, CONTRAT_VERSION_2_11 } from "./contrat-v2-11";
import { CONTRAT_V2_12_MARKDOWN, CONTRAT_VERSION_2_12 } from "./contrat-v2-12";
import { CONTRAT_V2_13_MARKDOWN, CONTRAT_VERSION_2_13 } from "./contrat-v2-13";
import { CONTRAT_VERSION_EN_SERVICE } from "./contrat-v2-9";
import { estDepuis2_11 } from "./regles-dossier";

export interface VersionASigner {
  /** La version inscrite dans la preuve et le certificat (« 2.9 », « 2.11 », « 2.12 », « 2.13 »). */
  version: string;
  /**
   * Le gabarit à remplir, seulement pour une version que `gabaritDuContrat` ne sert pas (2.11, 2.12, 2.13).
   * Absent : `texteDuContrat(valeurs)` comme avant.
   */
  gabarit?: string;
}

const EN_SERVICE: VersionASigner = Object.freeze({ version: CONTRAT_VERSION_EN_SERVICE });
const V2_11: VersionASigner = Object.freeze({
  version: CONTRAT_VERSION_2_11,
  gabarit: CONTRAT_V2_11_MARKDOWN,
});
const V2_12: VersionASigner = Object.freeze({
  version: CONTRAT_VERSION_2_12,
  gabarit: CONTRAT_V2_12_MARKDOWN,
});

const V2_13: VersionASigner = Object.freeze({
  version: CONTRAT_VERSION_2_13,
  gabarit: CONTRAT_V2_13_MARKDOWN,
});

/** La version écrite dans une signature antérieure (chaîne non vide), sinon `null`. */
function versionAnterieure(signature: unknown): string | null | undefined {
  if (signature === null || signature === undefined) return undefined;
  if (typeof signature !== "object" || Array.isArray(signature)) return null;
  if (!Object.hasOwn(signature, "version")) return null;
  const v = (signature as { version?: unknown }).version;
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

export function choisirVersionASigner(e: {
  allume: boolean;
  /** `contrat2_12Actif()` : la 2.12 pour qui n'a jamais signé. Absent : éteint. */
  allume2_12?: boolean;
  /** `contrat2_13Actif()` : la 2.13 pour qui n'a jamais signé. Absent : éteint. */
  allume2_13?: boolean;
  /** `ApporteurReseau.signatureApporteur` tel que lu en base (`null` : jamais signé). */
  signatureAnterieure: unknown;
}): VersionASigner {
  if (e.allume !== true) return EN_SERVICE;
  const anterieure = versionAnterieure(e.signatureAnterieure);
  // Jamais signé : la nouvelle version.
  if (anterieure === undefined) {
    if (e.allume2_13 === true) return V2_13;
    return e.allume2_12 === true ? V2_12 : V2_11;
  }
  // Déjà signé : la version du contrat signé est gardée (2.12 et 2.11 restent, tout le reste comme avant).
  // Les égalités 2.13 et 2.12 se testent AVANT `estDepuis2_11`, qui les couvre aussi.
  if (anterieure === CONTRAT_VERSION_2_13) return V2_13;
  if (anterieure === CONTRAT_VERSION_2_12) return V2_12;
  return anterieure !== null && estDepuis2_11(anterieure) ? V2_11 : EN_SERVICE;
}

/** Vrai si le choix porte les cases et libellés de la 2.11 (2.11 ou après). */
export function signeEn2_11(choix: VersionASigner): boolean {
  return estDepuis2_11(choix.version);
}
