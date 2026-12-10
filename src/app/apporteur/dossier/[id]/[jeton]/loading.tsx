// Chargement de l'espace apporteur : le squelette du nouveau design seulement quand il est allumé pour
// tous (`espaceV10Actif()`) ; sinon rien de visible, comme avant. Serveur, aucun JavaScript client.
// (Un identifiant pilote ne se lit pas ici : ce fichier ne reçoit pas l'identifiant de l'apporteur.)
import { espaceV10Actif } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";

import { AccueilChargement } from "./_v10/accueil/AccueilChargement";

export default function Chargement(): React.JSX.Element | null {
  return espaceV10Actif() ? <AccueilChargement /> : null;
}
