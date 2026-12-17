/**
 * Cliquet de délivrabilité 2027 de la famille « apporteurs » (lot E0 : BOUCHON, dettes mesurées le 2026-12-17).
 *
 * Le lot de famille ne fait que VIDER ces listes, à mesure que son habillage solde chaque règle. Une
 * violation nouvelle (un nom absent d'une liste) rougit ; une dette soldée rougit tant qu'elle reste listée.
 */
import type { CliquetFamille } from "./index";

export const CLIQUET_APPORTEURS: CliquetFamille = {
  dettes: {
    poids: [],
    texteBrutInfidele: [],
    texteBrutCommenceParLeLogo: [],
    images: [],
    lienHttp: [],
    domaineHorsListe: [],
    // liens du corps qui gardent le bleu par défaut de la bibliothèque d'e-mail (style en ligne du gabarit) ; la carte les remet en brique à l'écran
    bleu: ["apporteur-compte-a-confirmer", "apporteur-page-en-ligne"],
    reseauHorsLinkedin: [],
    titreEtLangue: [],
    opposition: [],
    budgetLiens: [],
    // objet de plus de 60 caractères (texte du gabarit, inchangé par la refonte visuelle)
    objetTrop60: ["apporteur-apres-echange", "garde-collaborateur-arrivee"],
    objetDiagnosticIA: [],
  },
};
