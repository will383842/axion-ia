/**
 * Habillage de la famille « formation » (lot E3, maquette 03) : la pastille « Formation » et, sur la convocation,
 * les deux rappels et le lien de présence, un bloc « Informations pratiques » entre le titre et le corps.
 *
 * Décisions tenues AILLEURS : le lien d'opposition et le réseau suivent la règle actuelle (`regles.ts`) ; le budget
 * de liens du gabarit est inchangé (le bloc n'ajoute aucun lien).
 *
 * ⛔ Cet habillage ne réécrit aucun texte du corps, ne recalcule aucune date : voir `formation-recap.ts`.
 */
import type { ReactNode } from "react";
import { Recapitulatif } from "../blocs";
import type { Habillage } from "../habillage";
import { recapFormation, vedetteFormation } from "./formation-recap";

export const HABILLAGE_FORMATION: Habillage = {
  pastille: (c): string | undefined =>
    c.layout.eyebrow ?? (c.locale === "fr" ? "Formation" : "Training"),
  avantCorps: (c): ReactNode => {
    const recap = recapFormation(c.nom, c.payload, c.locale);
    return recap === null ? null : (
      <Recapitulatif
        titre={recap.titre}
        lignes={recap.lignes}
        vedette={vedetteFormation(recap, c.locale)}
        locale={c.locale}
      />
    );
  },
};
