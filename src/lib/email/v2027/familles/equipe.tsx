/**
 * Habillage de la famille « equipe » (lot E6, maquette 06) : la pastille « Équipe » (ou « Votre candidature »
 * pour les candidats) et, sur la proposition de mission faite à un formateur, la carte « La mission » entre le
 * titre et le corps.
 *
 * Décisions tenues AILLEURS : le lien d'opposition suit la règle actuelle (`regles.ts`) ; le réseau est retiré
 * de l'accusé de candidature (sobriété, `regles.ts`) ; la signature n'est posée que par les gabarits qui la
 * demandent (aucun gabarit candidat ne la demande). Le budget de liens du gabarit est inchangé : la carte n'ajoute
 * aucun lien.
 *
 * ⛔ Cet habillage ne réécrit aucun texte du corps et n'ajoute aucun mot aux 53 textes des formateurs
 * indépendants (soumis à validation) : voir `equipe-recap.ts`.
 */
import type { ReactNode } from "react";
import { Recapitulatif } from "../blocs";
import type { Habillage } from "../habillage";
import { libellePastilleEquipe, recapEquipe } from "./equipe-recap";

export const HABILLAGE_EQUIPE: Habillage = {
  pastille: (c): string | undefined => {
    if (c.layout.eyebrow) return c.layout.eyebrow;
    return libellePastilleEquipe(c.nom, c.payload, c.locale);
  },
  avantCorps: (c): ReactNode => {
    const recap = recapEquipe(c.nom, c.payload);
    return recap === null ? null : (
      <Recapitulatif titre={recap.titre} lignes={recap.lignes} locale={c.locale} />
    );
  },
};
