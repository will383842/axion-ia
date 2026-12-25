/**
 * Cliquet de délivrabilité 2027 de la famille « facturation » (lot E4, mesuré le 2026-12-17).
 *
 * Aucune dette : les 16 noms rendus par le châssis 2027 respectent les 13 règles, dont « opposition » qui,
 * depuis E4, COMPTE comme faute tout lien d'opposition en facturation (y compris sur les envois de famille B).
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
