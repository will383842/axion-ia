/**
 * Interrupteur de la refonte 2027 (header et footer), posé À LA CONSTRUCTION.
 *
 * `"ancienne"` = le site actuel, seul visible du public. `"nouvelle"` = le nouvel en-tête / pied v2027.
 * Basculer = une PR d'une ligne (+ le délai d'une mise en ligne) ; revenir = la PR inverse.
 * Décision de Will tant que le « oui » écrit de Williams n'est pas donné : tout reste à `"ancienne"`.
 *
 * Aucun cookie, aucun en-tête, aucune variable d'environnement : une page statique le reste.
 * L'aperçu admin passe par `draftMode()` (cf. `apercu.ts`).
 */
export const REFONTE = { header: "ancienne", footer: "ancienne" } as const;

export type ChoixRefonte = "ancienne" | "nouvelle";
