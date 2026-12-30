import type { Assertion } from "vitest";

/**
 * Mémoire de la vérification des types (2026-12-30).
 *
 * Vitest 2 déclare `expect<T>(actual: T): Assertion<T>`. Aucun contrôle ne lit ce `T`
 * (`toBe`, `toEqual`… acceptent n'importe quel type attendu), mais TypeScript recopie tous
 * les membres d'`Assertion` pour chaque type différent passé à `expect`, puis les garde
 * jusqu'à la fin. Le dépôt compte environ 200 000 appels.
 *
 * Cette signature passe avant celle de Vitest et rend toujours le même `Assertion<unknown>`.
 * L'expression donnée à `expect` et le nom de l'assertion restent contrôlés. `expect<X>(…)`,
 * avec un type écrit, garde la signature d'origine.
 *
 * À relire si une montée de Vitest donne un rôle à `T`.
 */
declare module "vitest" {
  interface ExpectStatic {
    (actual: unknown, message?: string): Assertion<unknown>;
  }
}
