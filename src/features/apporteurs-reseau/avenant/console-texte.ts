/**
 * Avenant 2.8 (lot S3) — le texte de l'avenant et ses empreintes.
 *
 * Le MODÈLE (`TEXTE_AVENANT_2_8`) est identique pour tous : il porte des `{{…}}` et un passage
 * conditionnel, remplis pour chaque apporteur par `remplirTexteAvenant2_8` (dans
 * `texte-avenant-2-8.ts`). Ce n'est donc pas un texte prêt à envoyer tel quel.
 *
 * `TEXTE_CONTRAT_SHA256` est l'empreinte du texte 2.8 canonique (`CONTRAT_V2_MARKDOWN`) : elle
 * identifie LA version du contrat que l'avenant met en place, pas le contrat rempli d'un
 * apporteur donné.
 *
 * Module léger : `node:crypto` + `contrat-v2.ts`, ni Prisma, ni `server-only`.
 */

import { createHash } from "node:crypto";

import { CONTRAT_V2_MARKDOWN } from "../contrat-v2";
import { TEXTE_AVENANT_2_8 } from "./texte-avenant-2-8";

export {
  TEXTE_AVENANT_2_8,
  remplirTexteAvenant2_8,
  type ValeursAvenant2_8,
} from "./texte-avenant-2-8";

/** Version que l'avenant met en place. */
export const VERSION_AVENANT_CIBLE = "2.8";

/** Empreinte SHA-256 hexadécimale d'un texte, en UTF-8. */
export function sha256Texte(texte: string): string {
  return createHash("sha256").update(texte, "utf8").digest("hex");
}

export const TEXTE_AVENANT_SHA256 = sha256Texte(TEXTE_AVENANT_2_8);
export const TEXTE_CONTRAT_SHA256 = sha256Texte(CONTRAT_V2_MARKDOWN);

/**
 * Empreintes des modèles de contrat 2.8 NON REMPLIS qui portent la clause transitoire de
 * l'article 13.5 (« Par exception, les présentations encore en attente d'attribution… »).
 *
 * C'est la liste figée que la bascule (lot S5) vérifie contre `texteContratSha256` avant de
 * faire passer une présentation en attente à la règle du premier rendez-vous tenu : une ligne
 * dont l'empreinte n'y figure pas ne porte pas la clause et ne doit pas basculer.
 *
 * L'empreinte est FIGÉE EN DUR, pas recalculée depuis `CONTRAT_V2_MARKDOWN` : si le contrat est
 * retouché, le test d'empreinte échoue (et la liste ne se met pas à jour toute seule, ce qui
 * ferait basculer en silence un contrat qui ne porte plus la clause).
 */
export const EMPREINTES_CONTRAT_2_8_AVEC_CLAUSE_TRANSITOIRE: readonly string[] = [
  "d8884a8145c20fefe432dfffe860d0b7016a118800b126ade4623755b889663c",
];
