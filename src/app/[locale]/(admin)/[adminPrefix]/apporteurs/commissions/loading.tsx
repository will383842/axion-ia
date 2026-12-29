// Attente propre à cette section : la barre de sections reste en place (elle vit dans le layout),
// seul le contenu est remplacé par le squelette commun des pages apporteurs.
import { EtatChargement } from "@/components/admin/ui/console/Etats";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import Defaut from "../loading";

export default function Loading(): React.ReactElement {
  return consoleDessinActif() ? <EtatChargement nom="Chargement des commissions" /> : <Defaut />;
}
