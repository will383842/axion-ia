// Attente de la section : squelette commun des pages apporteurs, ou celui du nouveau dessin.
import { EtatChargement } from "@/components/admin/ui/console/Etats";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import Squelette from "../loading";

export default function Loading(): React.ReactElement {
  return consoleDessinActif() ? <EtatChargement /> : <Squelette />;
}
