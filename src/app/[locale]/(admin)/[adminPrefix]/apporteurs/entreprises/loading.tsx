// Attente propre à cette section : la barre de sections reste en place (elle vit dans le layout),
// seul le contenu est remplacé par le squelette commun des pages apporteurs, ou par celui du
// nouveau dessin quand il est allumé.
import { EtatChargement } from "@/components/admin/ui/console/Etats";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import Attente from "../loading";

export default function Loading(): React.ReactElement {
  return consoleDessinActif() ? <EtatChargement /> : <Attente />;
}
