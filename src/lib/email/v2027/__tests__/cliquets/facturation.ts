/**
 * Cliquet de délivrabilité 2027 de la famille « facturation » (lot E4, mesuré le 2026-12-17).
 *
 * Aucune dette : les 16 noms rendus par le châssis 2027 respectent les 13 règles, dont
 * « opposition » : lien présent sur les envois de famille B (devis…), jamais en famille A (factures, paiements).
 * Une violation nouvelle rougit ; il n'y a rien à vider.
 */
import type { CliquetFamille } from "./index";

export const CLIQUET_FACTURATION: CliquetFamille = {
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
