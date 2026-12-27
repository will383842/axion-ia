/**
 * Cliquet de délivrabilité 2027 de la famille « apporteurs » (lot E5, mesuré le 2026-12-17).
 *
 * Restent deux listes de dettes (poids, objet trop long), toutes deux dans le TEXTE d'un gabarit de la zone V10/S3 (lecture seule pour
 * ce lot) : l'habillage de la famille ne peut pas les solder. Une violation nouvelle rougit ; une dette soldée
 * (par le lot V10/S3, dans le gabarit) rougit tant qu'elle reste listée : il faudra alors la retirer d'ici.
 */
import type { CliquetFamille } from "./index";

export const CLIQUET_APPORTEURS: CliquetFamille = {
  dettes: {
    // avenant « option d'appel » : l'e-mail porte la COPIE ENTIÈRE du texte contractuel accepté (article 15.1), environ
    // 62 Ko, sous l'alarme de 90 Ko : le poids vient du texte figé, pas de l'habillage.
    poids: ["apporteur-avenant-appel-enregistre"],
    texteBrutInfidele: [],
    texteBrutCommenceParLeLogo: [],
    images: [],
    lienHttp: [],
    domaineHorsListe: [],
    bleu: [],
    reseauHorsLinkedin: [],
    titreEtLangue: [],
    opposition: [],
    budgetLiens: [],
    // objet de plus de 60 caractères (texte du gabarit, inchangé par la refonte visuelle)
    // + deux gabarits dormants de la règle « appel réel » (lot S3, arrivés par main le 2026-12-19) : objet écrit dans `demande-appel.tsx`.
    objetTrop60: ["apporteur-apres-echange", "demande-appel-offre", "demande-appel-reservee"],
    objetDiagnosticIA: [],
  },
};
