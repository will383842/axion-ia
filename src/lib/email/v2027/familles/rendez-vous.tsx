/**
 * Habillage de la famille « rendez-vous » (lot E2, maquette 02) : la pastille « Rendez-vous » et, quand la
 * charge porte la date d'un rendez-vous, une carte « Votre échange » (quand, durée, où) entre le titre et le corps.
 *
 * Décisions tenues AILLEURS : les objets restent ceux des gabarits (D10, le lot EC corrige « Diagnostic IA »
 * dans `appel-rappel.tsx`) ; le lien « Ne plus recevoir » est GARDÉ sur les confirmations de service (défaut du
 * § 5.2, point 2) et le budget de liens des gabarits est inchangé (la carte n'ajoute aucun lien).
 *
 * ⛔ Cet habillage ne réécrit aucun texte du corps, ne recalcule aucune date : voir `rendez-vous-recap.ts`.
 * ⛔ Il ne dit jamais « Diagnostic IA » : une pastille de gabarit qui le dit est remplacée par « Rendez-vous ».
 */
import type { ReactNode } from "react";
import { Recapitulatif } from "../blocs";
import type { Habillage } from "../habillage";
import { recapRendezVous, vedetteRendezVous } from "./rendez-vous-recap";

export const HABILLAGE_RENDEZ_VOUS: Habillage = {
  pastille: (c): string | undefined => {
    const propre = c.layout.eyebrow;
    if (propre !== undefined && propre.trim() !== "" && !/diagnostic\s+ia/i.test(propre)) {
      return propre;
    }
    return c.locale === "fr" ? "Rendez-vous" : "Appointment";
  },
  avantCorps: (c): ReactNode => {
    const recap = recapRendezVous(c.nom, c.payload, c.locale);
    return recap === null ? null : (
      <Recapitulatif
        titre={recap.titre}
        lignes={recap.lignes}
        vedette={vedetteRendezVous(recap, c.locale)}
        locale={c.locale}
      />
    );
  },
};
