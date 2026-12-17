/**
 * Le plan que lit le générateur : liste PRIORITAIRE (titres 2027) d'abord, plan 365 ensuite.
 * Les deux partagent la même clé d'idempotence (`plan365:v1:<id>`, identifiants disjoints), donc
 * les mêmes places du jour et les mêmes limites : « chaque sujet n'est pris qu'une fois ».
 * Worker uniquement (jamais importé côté client).
 */
import { PLAN_365 } from "./donnees";
import { TITRES_2027_PRIORITE } from "./titres-2027-donnees";
import type { SujetPlan365 } from "./types";

export const PLAN_COMPLET: ReadonlyArray<SujetPlan365> = [...TITRES_2027_PRIORITE, ...PLAN_365];
