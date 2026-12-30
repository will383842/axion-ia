/**
 * Un identifiant a-t-il la forme d'un UUID ?
 *
 * 2026-09-02 — audit UI de la console : `/kb-readonly/<slug>` (et donc
 * `/connaissances/<slug>/apercu`) plantait en erreur serveur (React #441,
 * bandeau « incident signalé ») parce que l'action `getEntryAction` valide
 * `z.string().uuid()` et lève une ZodError sur un slug. Un identifiant mal
 * formé est un 404, pas un incident. Colonne Prisma `@db.Uuid` : Postgres
 * rejetterait de toute façon la valeur.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

const FORME_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * La valeur a-t-elle la FORME qu'une colonne `@db.Uuid` accepte (8-4-4-4-12 en hexadécimal) ?
 * Plus large que `isUuid` (qui exige une version RFC) : sert aux adresses de fiches, où une
 * donnée existante ne doit jamais devenir « introuvable ».
 */
export function aFormeUuid(value: unknown): value is string {
  return typeof value === "string" && FORME_UUID_RE.test(value);
}
