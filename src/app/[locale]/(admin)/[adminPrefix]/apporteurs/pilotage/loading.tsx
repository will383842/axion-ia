// Attente de l'écran : au nouveau dessin, sa propre forme ; sinon, l'attente commune des apporteurs.
import { EtatChargement } from "@/components/admin/ui/console";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import AttenteApporteurs from "../loading";

export default function Loading(): React.ReactElement {
  return consoleDessinActif() ? <EtatChargement /> : <AttenteApporteurs />;
}
