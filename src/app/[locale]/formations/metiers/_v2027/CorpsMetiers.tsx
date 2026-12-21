import { ListeFormations2027 } from "./ListeFormations";
import { CONFIG_METIERS } from "./contenu-2027";

/** /fr/formations/metiers v2027 : composant serveur, aucun JavaScript client. */
export function CorpsMetiers2027() {
  return <ListeFormations2027 config={CONFIG_METIERS} />;
}
