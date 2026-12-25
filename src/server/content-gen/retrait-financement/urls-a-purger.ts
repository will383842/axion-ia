/**
 * URL à purger après le retrait : la décision porte sur la proposition FINALE (overrides compris),
 * jamais sur la proposition automatique. Sinon une page modifiée par le seul override reste en cache.
 */
import type { Proposition } from "./plan";

export function estModifie(finale: Proposition | null): boolean {
  return !!finale && Object.keys(finale.apres).length > 0;
}

/** Liste finale : sans doublon, triée. */
export function listeAPurger(urls: readonly string[]): string[] {
  return [...new Set(urls)].sort();
}
