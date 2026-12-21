import { CorpsIntervention2027 } from "../../coaching-decouverte/_v2027/CorpsIntervention";
import { CONFIG_DIRIGEANTS } from "./contenu-2027";

/** /fr/interventions/dirigeants v2027 : composant serveur, aucun JavaScript client. */
export function CorpsDirigeants2027() {
  return <CorpsIntervention2027 config={CONFIG_DIRIGEANTS} />;
}
