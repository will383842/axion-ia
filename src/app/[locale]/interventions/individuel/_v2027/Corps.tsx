import { CorpsIntervention2027 } from "../../coaching-decouverte/_v2027/CorpsIntervention";
import { CONFIG_INDIVIDUEL } from "./contenu-2027";

/** /fr/interventions/individuel v2027 : composant serveur, aucun JavaScript client. */
export function CorpsIndividuel2027() {
  return <CorpsIntervention2027 config={CONFIG_INDIVIDUEL} />;
}
