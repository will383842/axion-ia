import { ListeFormations2027 } from "../../metiers/_v2027/ListeFormations";
import { CONFIG_SECTEURS } from "./contenu-2027";

/** /fr/formations/secteurs v2027 : composant serveur, aucun JavaScript client. */
export function CorpsSecteurs2027() {
  return <ListeFormations2027 config={CONFIG_SECTEURS} />;
}
