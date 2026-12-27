/**
 * L'avenant à proposer à UN apporteur, d'après la version de son contrat EN VIGUEUR (avenant n° 2, contrat 2.11).
 *
 * Version en vigueur = la `versionCible` du dernier avenant ENREGISTRÉ dont la date d'effet est atteinte, sinon la
 * version signée. Puis :
 *   · en vigueur antérieure à 2.8 → avenant n° 1 (version 2.8), comme aujourd'hui ;
 *   · en vigueur 2.8 ou 2.9 (y compris signé 2.6 puis passé en 2.8 par l'avenant n° 1), interrupteur
 *     `APPORTEURS_CONTRAT_2_11` allumé → avenant n° 2 (version 2.11) ;
 *   · en vigueur 2.11 (signée, ou par l'avenant n° 2), interrupteur `APPORTEURS_CONTRAT_2_12` allumé → avenant
 *     n° 3 (version 2.12) ;
 *   · sinon (2.10, 2.12 ou plus, ou interrupteur éteint) → rien.
 * Interrupteur `APPORTEURS_CONTRAT_2_13` allumé : en vigueur 2.6, 2.8, 2.9 ou 2.11 → avenant n° 4 (version 2.13),
 * à la place des n° 1, 2 et 3. Une version antérieure à la 2.6 reste sur le n° 1.
 *
 * `VERSION_AVENANT_CIBLE` (« 2.8 ») n'est pas modifié : c'est la cible de l'avenant n° 1. La `versionDepart` écrite
 * sur la ligne est la version EN VIGUEUR rendue ici.
 *
 * Module pur (aucune base, aucun `server-only`) : les lectures sont faites par l'appelant.
 */

import { avenantEnVigueur, versionNormalisee } from "../regle-attribution";
import { VERSION_AVENANT_CIBLE } from "./console-texte";
import { VERSION_AVENANT_CIBLE_2_11, VERSIONS_SIGNEES_AVENANT_2_11 } from "./texte-avenant-2-11";
import { VERSION_AVENANT_CIBLE_2_12, VERSIONS_SIGNEES_AVENANT_2_12 } from "./texte-avenant-2-12";
import { VERSION_AVENANT_CIBLE_2_13, VERSIONS_SIGNEES_AVENANT_2_13 } from "./texte-avenant-2-13";

export type AvenantAProposer =
  | { numero: 1; versionCible: "2.8" }
  | { numero: 2; versionCible: "2.11" }
  | { numero: 3; versionCible: "2.12" }
  | { numero: 4; versionCible: "2.13" };

export const AVENANT_N1: AvenantAProposer = { numero: 1, versionCible: "2.8" };
export const AVENANT_N2: AvenantAProposer = { numero: 2, versionCible: "2.11" };
export const AVENANT_N3: AvenantAProposer = { numero: 3, versionCible: "2.12" };
export const AVENANT_N4: AvenantAProposer = { numero: 4, versionCible: "2.13" };

/**
 * Le numéro d'avenant de la série de la Société (1 à 4) d'une version cible lue en base ; `null` pour toute autre
 * valeur. ⚠️ Le titre se déduit de `versionCible`, jamais de `ApporteurAvenant.numero` (rang par personne).
 */
export function numeroAvenantDe(versionCible: unknown): 1 | 2 | 3 | 4 | null {
  if (versionCible === VERSION_AVENANT_CIBLE) return 1;
  if (versionCible === VERSION_AVENANT_CIBLE_2_11) return 2;
  if (versionCible === VERSION_AVENANT_CIBLE_2_12) return 3;
  if (versionCible === VERSION_AVENANT_CIBLE_2_13) return 4;
  return null;
}

/** « 2.10 » → [2, 10] ; comparaison en nombres. */
function plusRecente(a: string, b: string): boolean {
  const [a1 = 0, a2 = 0] = a.split(".").map(Number);
  const [b1 = 0, b2 = 0] = b.split(".").map(Number);
  return a1 !== b1 ? a1 > b1 : a2 > b2;
}

/**
 * La version du contrat EN VIGUEUR à `maintenant` : la `versionCible` du dernier avenant enregistré dont la date
 * d'effet est atteinte (si elle est plus récente que la version signée), sinon la version signée. `null` si la
 * version signée est illisible.
 */
export function versionEnVigueur(
  versionSignee: string | null,
  avenantsEnregistres: unknown,
  maintenant: Date,
): string | null {
  const signee = versionNormalisee(versionSignee);
  if (signee === null) return null;
  const enVigueur = avenantEnVigueur(avenantsEnregistres, maintenant);
  const cible =
    enVigueur && typeof enVigueur === "object" && Object.hasOwn(enVigueur, "versionCible")
      ? versionNormalisee((enVigueur as { versionCible?: unknown }).versionCible)
      : null;
  return cible !== null && plusRecente(cible, signee) ? cible : signee;
}

/** L'avenant à proposer pour une version en vigueur ; `null` : rien à proposer. */
export function avenantPourVersion(
  enVigueur: string | null,
  contrat2_11Allume: boolean,
  contrat2_12Allume = false,
  contrat2_13Allume = false,
): AvenantAProposer | null {
  if (enVigueur === null) return null;
  if (contrat2_13Allume && VERSIONS_SIGNEES_AVENANT_2_13.includes(enVigueur)) return AVENANT_N4;
  if (plusRecente(VERSION_AVENANT_CIBLE, enVigueur)) return AVENANT_N1;
  if (contrat2_11Allume && VERSIONS_SIGNEES_AVENANT_2_11.includes(enVigueur)) return AVENANT_N2;
  if (contrat2_12Allume && VERSIONS_SIGNEES_AVENANT_2_12.includes(enVigueur)) return AVENANT_N3;
  return null;
}
