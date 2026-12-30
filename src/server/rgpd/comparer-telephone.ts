/**
 * Recherche d'une personne par téléphone (`scripts/rgpd-rechercher-personne.ts`).
 *
 * Un numéro qu'on n'a pas su lire n'est PAS un numéro différent : répondre « aucune donnée » à une demande d'accès
 * alors que des lignes n'ont pas pu être comparées serait faux.
 */
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { lireTelephone } from "@/lib/telephone";

export type Comparaison = "oui" | "non" | "illisible";

/** `null` si la valeur est abîmée ou la clé absente. */
function dechiffrer(stocke: string): string | null {
  try {
    const clair = decryptPii(stocke);
    return clair === PII_DECRYPT_PLACEHOLDER ? null : clair;
  } catch {
    return null;
  }
}

export function comparerTelephone(stocke: string | null, e164: string): Comparaison {
  if (!stocke) return "non";
  const clair = dechiffrer(stocke);
  if (clair === null) return "illisible";
  if (clair.trim() === "") return "non";
  const lu = lireTelephone(clair);
  if (!lu.ok) return "illisible";
  return lu.e164 === e164 ? "oui" : "non";
}

/** Un nom abîmé n'arrête pas la recherche : la ligne trouvée reste annoncée. */
export function nomPourApercu(stocke: string | null): string {
  if (!stocke) return "—";
  return dechiffrer(stocke) ?? "nom illisible";
}

export function conclusionTelephone(trouvees: number, nonCompares: number): string {
  const total =
    trouvees > 0
      ? `${trouvees} enregistrement(s).`
      : nonCompares > 0
        ? "Aucun enregistrement reconnu, mais la recherche est INCOMPLÈTE."
        : "Aucune donnée trouvée pour ce numéro dans les demandes du site.";
  if (nonCompares === 0) return total;
  return `${total}\n⚠️ ${nonCompares} numéro(s) n'ont pas pu être comparés (illisibles ou non reconnus) : voir la liste ci-dessus.`;
}
