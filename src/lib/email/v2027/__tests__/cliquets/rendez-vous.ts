/**
 * Cliquet de délivrabilité 2027 de la famille « rendez-vous » (lot E0 : BOUCHON, dettes mesurées le 2026-12-17).
 *
 * Le lot de famille ne fait que VIDER ces listes, à mesure que son habillage solde chaque règle. Une
 * violation nouvelle (un nom absent d'une liste) rougit ; une dette soldée rougit tant qu'elle reste listée.
 */
import type { CliquetFamille } from "./index";

export const CLIQUET_RENDEZ_VOUS: CliquetFamille = {
  dettes: {
    poids: [],
    texteBrutInfidele: [],
    texteBrutCommenceParLeLogo: [],
    images: [],
    lienHttp: [],
    domaineHorsListe: [],
    // liens du corps qui gardent le bleu par défaut de la bibliothèque d'e-mail (style en ligne du gabarit) ; la carte les remet en brique à l'écran
    bleu: ["rdv-salon-confirme", "rdv-salon-rappel-j1", "rdv-salon-rappel-j2"],
    reseauHorsLinkedin: [],
    titreEtLangue: [],
    opposition: [],
    budgetLiens: [],
    objetTrop60: [],
    objetDiagnosticIA: [],
  },
};
