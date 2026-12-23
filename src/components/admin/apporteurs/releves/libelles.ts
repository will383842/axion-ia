// Libellés des écrans « relevés » : purs, partagés par les deux jeux de cartes et le graphique.
// Ils nomment l'état et le mois de chaque somme ; aucun calcul ici.
import type {
  CartesStatistiques,
  SourceChiffres,
} from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { moisLisible } from "./format";

export const ETAT_SOURCE: Readonly<Record<SourceChiffres, string>> = {
  releves: "relevés préparés",
  direct: "calcul direct, indicatif",
  aucune: "mois non préparé, rien trouvé",
};

export function notesCartes(cartes: CartesStatistiques) {
  const m = moisLisible(cartes.periode);
  const nonCalcule = `Non calculé : relevés de ${m} non préparés`;
  const origine =
    cartes.source === "releves"
      ? "d'après les relevés préparés"
      : "mois non préparé, calcul direct indicatif";
  return {
    signes:
      cartes.avecMouvement === null
        ? "Nombre actuel, pas celui d'un mois"
        : `Nombre actuel ; ${cartes.avecMouvement} avec au moins une ligne (facture ou avoir) en ${m}`,
    factures: `Autofactures émises en ${m}, avant avoirs (${origine})`,
    vires: cartes.viresTtcCents === null ? nonCalcule : `Virements datés de ${m}`,
    enAttente:
      cartes.enAttenteHtCents === null
        ? nonCalcule
        : `Pas encore viré à fin ${m}, quel que soit le mois d'origine (facturé ou en attente d'autofacture)`,
    cumul:
      cartes.cumulAnneeHtCents === null
        ? nonCalcule
        : `Facturé moins les avoirs, du 1er janvier à fin ${m}`,
  };
}
