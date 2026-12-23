/**
 * Cliquet de délivrabilité 2027 de la famille « informatif » (lot E8, mesuré le 2026-12-17).
 *
 * Aucune dette : les noms de la famille rendus par le châssis 2027 respectent les 13 règles, dont « opposition »
 * (lien visible, obligatoire hors famille A) et « reseauHorsLinkedin ». Une violation nouvelle rougit ; il n'y a
 * rien à vider.
 */
import type { CliquetFamille } from "./index";

export const CLIQUET_INFORMATIF: CliquetFamille = {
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
