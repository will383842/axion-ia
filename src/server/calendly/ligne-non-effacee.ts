import type { Prisma } from "../../../prisma/generated/client";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";

/**
 * Clause Prisma : « cette réservation n'a pas été effacée (RGPD art. 17) ».
 *
 * Écrite `OR [NULL, différent du marqueur]` : `{ not: X }` seul écarterait aussi les lignes dont le
 * nom est NULL (réservation pas encore enrichie), qu'il faut au contraire reprendre (cf. `refresh.ts`).
 *
 * Ce module existe pour que les routes (`src/app/api/**`) n'importent rien de `lib/rgpd-erase` :
 * la garde `aucun-effacement-automatique-de-personnes` refuse tout import dont le nom commence par
 * `erase`, y compris la constante du marqueur.
 */
export const LIGNE_NON_EFFACEE: Prisma.CalendlyEventWhereInput = {
  OR: [{ inviteeName: null }, { inviteeName: { not: ERASED_PLACEHOLDER } }],
};
