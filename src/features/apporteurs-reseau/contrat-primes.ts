/**
 * Challenges d'apporteurs — quelles versions du contrat prévoient les primes.
 *
 * Liste EXPLICITE : la version 2.13, signée directement ou mise en vigueur par l'avenant n° 4. Une
 * version suivante s'ajoute ici, et nulle part ailleurs.
 */
const VERSIONS_AVEC_PRIMES: readonly string[] = ["2.13"];

/** `null` (signature illisible) : refus, rien n'est supposé. */
export function contratCouvreLesPrimes(version: string | null): boolean {
  return version !== null && VERSIONS_AVEC_PRIMES.includes(version);
}
