import "server-only";

import { encryptPii } from "@/lib/pii-crypto";

/**
 * Adresse de contact privée d'une fiche collaborateur (`TeamMember.contactEmailEnc`), chiffrée comme le fait
 * `inviter.ts`. Rangée ici, côté équipe, et non dans `features/apporteurs-reseau` : le registre des colonnes
 * chiffrées (`pii-colonnes-chiffrees.ts`) ne couvre que les tables d'apporteurs ; les colonnes de l'équipe y
 * entreront dans le lot à part qu'il annonce.
 */
export function chiffrerAdresseContact(email: string): string | null {
  return encryptPii(email);
}
