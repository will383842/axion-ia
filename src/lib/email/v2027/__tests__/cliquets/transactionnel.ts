/**
 * Cliquet de délivrabilité 2027 de la famille « transactionnel » (lot E0 : BOUCHON, dettes mesurées le 2026-12-17).
 *
 * Le lot de famille ne fait que VIDER ces listes, à mesure que son habillage solde chaque règle. Une
 * violation nouvelle (un nom absent d'une liste) rougit ; une dette soldée rougit tant qu'elle reste listée.
 */
import type { CliquetFamille } from "./index";

export const CLIQUET_TRANSACTIONNEL: CliquetFamille = {
  dettes: {
    poids: [],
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
    objetTrop60: [],
    objetDiagnosticIA: [],
  },
};
