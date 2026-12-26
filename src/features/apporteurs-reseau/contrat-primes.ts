/**
 * Challenges d'apporteurs — quelles versions du contrat prévoient les primes.
 *
 * Liste EXPLICITE, VIDE aujourd'hui : aucune version signée ne prévoit encore les primes de
 * challenge. La version qui les prévoira (avenant) s'ajoute ici, et nulle part ailleurs.
 */
const VERSIONS_AVEC_PRIMES: readonly string[] = [];

/** `null` (signature illisible) : refus, rien n'est supposé. */
export function contratCouvreLesPrimes(version: string | null): boolean {
  return version !== null && VERSIONS_AVEC_PRIMES.includes(version);
}
