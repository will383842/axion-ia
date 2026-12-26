/**
 * Challenges d'apporteurs — réglages lus sur le serveur. Aucun montant n'est écrit dans le code.
 * Lus à chaque appel, sur le site ET sur le worker.
 */

/**
 * Prix net minimum d'une Journée qui compte, en centimes HT. `null` si le réglage est absent ou
 * illisible : l'appelant refuse alors (jamais un montant supposé).
 */
export function prixMinimumJourneeCents(): number | null {
  const brut = (process.env.APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS ?? "").trim();
  if (!/^[1-9]\d*$/.test(brut)) return null;
  const cents = Number(brut);
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Le réglage manque, ou diffère du montant écrit dans le règlement : on refuse, sans rien supposer. */
export class PrixMinimumNonRegle extends Error {
  constructor() {
    super("prix minimum d'une Journée non réglé ou différent du règlement");
    this.name = "PrixMinimumNonRegle";
  }
}
