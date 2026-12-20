/**
 * LA version du contrat que fait signer le dossier en ligne d'un apporteur (signature directe du contrat 2.11).
 *
 * Une seule règle, lue côté serveur par l'écran de signature, l'aperçu PDF et la signature elle-même :
 *   · interrupteur `APPORTEURS_CONTRAT_2_11` éteint → la version en service (2.9), exactement comme avant ;
 *   · allumé, aucune signature antérieure → 2.11 ;
 *   · allumé, signature antérieure en 2.11 (ou après) → 2.11 ;
 *   · allumé, signature antérieure plus ancienne (dossier 2.9 renvoyé « à compléter ») → la version en service :
 *     un contrat déjà signé garde sa version.
 *
 * Module pur (aucune base, aucun `server-only`) : la lecture est dans `version-a-signer-lecture.ts`.
 * Jamais importé par un composant client (le texte du contrat y est chargé).
 */
import { CONTRAT_V2_11_MARKDOWN, CONTRAT_VERSION_2_11 } from "./contrat-v2-11";
import { CONTRAT_VERSION_EN_SERVICE } from "./contrat-v2-9";
import { estDepuis2_11 } from "./regles-dossier";

export interface VersionASigner {
  /** La version inscrite dans la preuve et le certificat (« 2.9 », « 2.11 »). */
  version: string;
  /**
   * Le gabarit à remplir, seulement pour une version que `gabaritDuContrat` ne sert pas (2.11).
   * Absent : `texteDuContrat(valeurs)` comme avant.
   */
  gabarit?: string;
}

const EN_SERVICE: VersionASigner = Object.freeze({ version: CONTRAT_VERSION_EN_SERVICE });
const V2_11: VersionASigner = Object.freeze({
  version: CONTRAT_VERSION_2_11,
  gabarit: CONTRAT_V2_11_MARKDOWN,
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
  /** `ApporteurReseau.signatureApporteur` tel que lu en base (`null` : jamais signé). */
  signatureAnterieure: unknown;
}): VersionASigner {
  if (e.allume !== true) return EN_SERVICE;
  const anterieure = versionAnterieure(e.signatureAnterieure);
  // Jamais signé : la nouvelle version.
  if (anterieure === undefined) return V2_11;
  // Déjà signé : la version du contrat signé est gardée (2.11 reste 2.11, tout le reste comme avant).
  return anterieure !== null && estDepuis2_11(anterieure) ? V2_11 : EN_SERVICE;
}

/** Vrai si le choix est la version 2.11 (cases et libellés de la 2.11). */
export function signeEn2_11(choix: VersionASigner): boolean {
  return estDepuis2_11(choix.version);
}
