/**
 * Carte du hub Implantations v2027 : LA carte de France de référence (usage « regions ») : même dessin, même zoom,
 * mêmes gestes que sur l'accueil. Un point par région, lien vers sa page, au nom accessible. Les régions en toutes
 * lettres suivent dans la page (`#regions`) : la carte n'ajoute pas sa propre liste.
 */
import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";

export function CarteHub() {
  return <CarteFranceUnique usage="regions" sansListes />;
}
