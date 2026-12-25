/**
 * Registre des cliquets de délivrabilité 2027, un par famille (lot E0). ÉCRIT UNE FOIS : un lot de famille
 * (E1 à E8) n'édite que son fichier `<famille>.ts`, et ne fait que VIDER des listes.
 *
 * À ne pas confondre avec `templates/__tests__/cliquets/g*.ts` (partition G1 à G9 du chantier S, qui
 * mesure les CORPS des gabarits). Ceux-ci mesurent le rendu dans le châssis 2027.
 */
import type { FamilleEmail2027 } from "../../interrupteur";
import type { RegleV2027 } from "../regles-delivrabilite";
import { CLIQUET_ALERTES } from "./alertes";
import { CLIQUET_APPORTEURS } from "./apporteurs";
import { CLIQUET_EQUIPE } from "./equipe";
import { CLIQUET_FACTURATION } from "./facturation";
import { CLIQUET_FORMATION } from "./formation";
import { CLIQUET_INFORMATIF } from "./informatif";
import { CLIQUET_RENDEZ_VOUS } from "./rendez-vous";
import { CLIQUET_TRANSACTIONNEL } from "./transactionnel";

/** Pour chaque règle, les noms d'envoi de la famille qui la violent aujourd'hui (mesuré le 2026-12-17). */
export interface CliquetFamille {
  readonly dettes: Readonly<Record<RegleV2027, readonly string[]>>;
}

export const CLIQUETS: Readonly<Record<FamilleEmail2027, CliquetFamille>> = {
  transactionnel: CLIQUET_TRANSACTIONNEL,
  "rendez-vous": CLIQUET_RENDEZ_VOUS,
  formation: CLIQUET_FORMATION,
  facturation: CLIQUET_FACTURATION,
  apporteurs: CLIQUET_APPORTEURS,
  equipe: CLIQUET_EQUIPE,
  alertes: CLIQUET_ALERTES,
  informatif: CLIQUET_INFORMATIF,
};
