import { EtatChargement } from "@/components/admin/ui/console/Etats";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import Defaut from "../loading";

export default function Loading(): React.ReactElement {
  return consoleDessinActif() ? <EtatChargement nom="Chargement du versement" /> : <Defaut />;
}
