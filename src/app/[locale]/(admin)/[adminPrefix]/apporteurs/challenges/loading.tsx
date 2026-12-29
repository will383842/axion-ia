// Attente des challenges : au nouveau dessin, sa propre forme ; sinon, l'attente commune des
// pages apporteurs (la barre de sections reste en place, seul le contenu est remplacé).
import { EtatChargement } from "@/components/admin/ui/console";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import AttenteApporteurs from "../loading";

export default function Loading(): React.ReactElement {
  return consoleDessinActif() ? <EtatChargement /> : <AttenteApporteurs />;
}
