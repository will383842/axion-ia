/**
 * `alertes_systeme.cible_id` est une colonne UUID. Une adresse, un nom d'événement ou une
 * empreinte hexadécimale y font échouer l'écriture (« invalid input syntax for type uuid ») et
 * l'alerte n'est JAMAIS créée — l'erreur étant avalée par les appelants. Module sans base ni
 * `next-auth` : utilisable par le worker.
 */
import { createHash } from "node:crypto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function estUuid(valeur: string): boolean {
  return UUID.test(valeur);
}

/** UUID déterministe (SHA-256) d'une valeur quelconque : même valeur = même cible. */
export function cibleIdAlerteDepuisTexte(valeur: string): string {
  const h = createHash("sha256").update(valeur).digest("hex").slice(0, 32);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Un UUID reste tel quel (dédup et résolution existantes inchangées) ; le reste est converti. */
export function normaliserCibleId(valeur: string): string {
  return estUuid(valeur) ? valeur : cibleIdAlerteDepuisTexte(valeur);
}
