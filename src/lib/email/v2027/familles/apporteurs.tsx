/**
 * Habillage de la famille « apporteurs » (lot E5, maquette 05).
 *
 * Ce que le châssis fait DÉJÀ pour cette famille, sans rien ici (il lit `habillageApporteur`, lecture seule) :
 * la salutation seule sur sa ligne, la signature courte, « Ce lien vous est personnel : ne le transférez pas. »
 * sous le bouton, « Ouvrir mon espace d'apporteur » et « Lien perdu ? » au pied. Le vouvoiement reste celui des
 * gabarits (décision de Will du 29/09 : tout ce que reçoit un candidat vouvoie ; le plan disait « tutoiement »).
 *
 * Ce que ce fichier ajoute : la pastille de rubrique et, sur deux messages seulement, « Ce qui se passe ensuite »
 * (en 3 étapes, là où le corps le dit déjà). Voir `apporteurs-recap.ts` pour les règles.
 *
 * ⛔ Il ne réécrit aucun texte du corps et n'ajoute aucun bloc au pied : les liens et la règle d'opposition
 * (`regles.ts`) sont ceux d'avant. Le budget de liens du gabarit est inchangé : les étapes ne portent aucun lien.
 */
import type { ReactNode } from "react";
import { Etapes } from "../blocs";
import type { Habillage } from "../habillage";
import { etapesApporteurs, libellePastilleApporteurs } from "./apporteurs-recap";

export const HABILLAGE_APPORTEURS: Habillage = {
  pastille: (c): string | undefined => {
    // Le surtitre posé par le gabarit prime.
    if (c.layout.eyebrow) return c.layout.eyebrow;
    return libellePastilleApporteurs(c.nom, c.layout.title);
  },
  apresCorps: (c): ReactNode => {
    const etapes = etapesApporteurs(c.nom, c.payload);
    return etapes === null ? null : <Etapes titre={etapes.titre} etapes={etapes.etapes} />;
  },
};
