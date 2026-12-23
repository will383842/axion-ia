// Libellés des écrans « relevés » : purs, partagés par les deux jeux de cartes et le graphique.
// Ils nomment l'état et le mois de chaque somme ; aucun calcul ici.
import type {
  CartesStatistiques,
  SourceChiffres,
} from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { deMois, moisLisible } from "./format";

export const ETAT_SOURCE: Readonly<Record<SourceChiffres, string>> = {
  releves: "relevés déjà préparés, hors correctifs",
  direct: "calcul direct, indicatif",
  aucune: "mois non préparé, rien trouvé",
};

export function notesCartes(cartes: CartesStatistiques) {
  const m = moisLisible(cartes.periode);
  const nonCalcule = `Non calculé : relevés ${deMois(cartes.periode)} non préparés`;
  // Le calcul direct écarte les lignes reprises par un avoir ; les relevés lisent le total des pièces.
  const factures =
    cartes.source === "releves"
      ? `Autofactures émises en ${m}, avant avoirs (d'après les relevés déjà préparés, hors relevés correctifs)`
      : `Autofactures émises en ${m}, hors lignes reprises par un avoir (mois non préparé, calcul direct indicatif)`;
  return {
    signes:
      cartes.avecMouvement === null
        ? "Nombre actuel, pas celui d'un mois"
        : `Nombre actuel ; ${cartes.avecMouvement} avec au moins une ligne (facture ou avoir) en ${m}`,
    factures,
    vires: cartes.viresTtcCents === null ? nonCalcule : `Virements confirmés en ${m}`,
    enAttente:
      cartes.enAttenteHtCents === null
        ? nonCalcule
        : `Non viré à fin ${m}, quel que soit le mois d'origine, avant avoirs, lignes retenues comprises`,
    cumul:
      cartes.cumulAnneeHtCents === null
        ? nonCalcule
        : `Facturé moins les avoirs depuis le 1er janvier, pour les apporteurs ayant un relevé en ${m}`,
  };
}
