import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { ListeFormations2027 } from "../../metiers/_v2027/ListeFormations";
import { CONFIG_SECTEURS } from "./contenu-2027";
import { MosaiqueSecteurs } from "./MosaiqueSecteurs";

/** /fr/formations/secteurs v2027 : composant serveur, aucun JavaScript client. */
export function CorpsSecteurs2027() {
  return (
    <>
      <FeuillePage2027 cle="formations-secteurs" />
      <ListeFormations2027 config={CONFIG_SECTEURS} visuel={<MosaiqueSecteurs />} />
    </>
  );
}
