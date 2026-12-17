/**
 * Habillage de la famille « transactionnel » (lot E0 : BOUCHON).
 *
 * Le lot de famille (E1 à E8) remplit CE fichier et `transactionnel-recap.ts`, et lui seul : il ne touche ni le
 * châssis, ni le registre `index.ts` (écrit une fois), ni un gabarit. Tant qu'il n'est pas écrit, la famille
 * porte le châssis commun sans rien de plus.
 */
import { HABILLAGE_NEUTRE, type Habillage } from "../habillage";

export const HABILLAGE_TRANSACTIONNEL: Habillage = HABILLAGE_NEUTRE;
