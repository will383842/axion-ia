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
  const factures =
    cartes.source === "releves"
      ? `Autofactures émises en ${m}, avant avoirs (d'après les relevés déjà préparés, hors relevés correctifs)`
      : `Autofactures émises en ${m}, avant avoirs (mois non préparé, calcul direct indicatif)`;
  return {
    signes:
      cartes.avecMouvement === null
        ? "Nombre actuel, pas celui d'un mois"
        : `Nombre actuel ; ${cartes.avecMouvement} avec au moins une ligne (facture ou avoir) en ${m}`,
    factures,
    vires:
      cartes.viresTtcCents === null
        ? nonCalcule
        : `Virements confirmés en ${m} (hors relevés correctifs)`,
    enAttente:
      cartes.enAttenteHtCents === null
        ? nonCalcule
        : `Facturé non viré ou en attente d'autofacture à fin ${m}, quel que soit le mois d'origine, après avoirs imputés, lignes retenues comprises sauf celles annulées par un avoir (hors relevés correctifs)`,
    cumul:
      cartes.cumulAnneeHtCents === null
        ? nonCalcule
        : `Facturé moins les avoirs, du 1er janvier à fin ${m}, tous apporteurs`,
  };
}
