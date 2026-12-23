/**
 * La salutation d'un gabarit à partir de la clé FACULTATIVE `salutation` de sa
 * charge (lot S6). Clé absente (ancienne charge, ancien émetteur) ou valeur non
 * objet → « Bonjour, » : jamais de repli sur un nom complet ou une raison
 * sociale. Module PUR.
 */

import { salutation, type IdentiteSalutation } from "./salutation";

export function salutationDeCharge(payload: unknown, locale: string): string {
  const brut = (payload as { salutation?: unknown } | null | undefined)?.salutation;
  const identite =
    typeof brut === "object" && brut !== null && !Array.isArray(brut)
      ? (brut as IdentiteSalutation)
      : {};
  return salutation(identite, locale);
}
