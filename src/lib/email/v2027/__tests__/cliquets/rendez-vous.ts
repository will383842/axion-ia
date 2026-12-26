/**
 * Cliquet de délivrabilité 2027 de la famille « rendez-vous » (lot E2, mesuré le 2026-12-17).
 *
 * Aucune dette : les liens du salon, qui gardaient le bleu par défaut de la bibliothèque d'e-mail, ont reçu la
 * couleur de marque dans `rdv-salon.tsx` (second contrôle du 2026-12-26). Une violation nouvelle rougit.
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
    bleu: [],
    reseauHorsLinkedin: [],
    titreEtLangue: [],
    opposition: [],
    budgetLiens: [],
    objetTrop60: [],
    objetDiagnosticIA: [],
  },
};
