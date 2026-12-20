/**
 * Cliquet de délivrabilité 2027 de la famille « apporteurs » (lot E5, mesuré le 2026-12-17).
 *
 * Restent deux listes de dettes (bleu, objet trop long), toutes deux dans le TEXTE ou le STYLE d'un gabarit de la zone V10/S3 (lecture seule pour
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
    // liens du corps (`<Link>` sans couleur dans `apporteur-compte.tsx` et `apporteur-page-en-ligne.tsx`, zone V10) : le HTML garde le bleu par défaut de la bibliothèque d'e-mail (#067df7), la carte les remet en brique à l'écran. À solder en donnant une couleur au lien dans ces deux gabarits (demande à V10)
    bleu: ["apporteur-compte-a-confirmer", "apporteur-page-en-ligne"],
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
