/**
 * Pièces communes du nouveau dessin de la console apporteurs (lot 6-H1). Elles supposent la peau
 * `PeauConsole` (classe `.console-dessin`), qui définit les couleurs. Boutons, pastilles, en-tête
 * de page et onglets de filtre : ceux de `@/components/admin/ui`, habillés par la peau.
 * Un lot qui a besoin d'une pièce de plus la demande à 6-H1 ; on ne modifie pas ce dossier ailleurs.
 */
export { PeauConsole } from "./PeauConsole";
export { initiales } from "./initiales";
export { Avatar, PileAvatars } from "./Avatar";
export { Anciennete } from "./Anciennete";
export { Chemin, type Etape } from "./Chemin";
export { Anneau } from "./Anneau";
export { Histogramme, type PointHistogramme } from "./Histogramme";
export { Segments } from "./Segments";
export { FeuilleDate } from "./FeuilleDate";
export { Tiroir } from "./Tiroir";
export { BoutonIcone } from "./BoutonIcone";
export { Carte } from "./Carte";
export { Repli } from "./Repli";
export { ListeLignes, Ligne, Couples } from "./Listes";
export { Bandeau } from "./Bandeau";
export { EtatChargement, EtatVide, EtatErreur } from "./Etats";
