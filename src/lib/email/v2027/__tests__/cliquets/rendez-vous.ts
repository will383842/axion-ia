/**
 * Cliquet de délivrabilité 2027 de la famille « rendez-vous » (lot E2, mesuré le 2026-12-17).
 *
 * Une seule dette reste, et elle n'est pas soldable sans toucher un gabarit (interdit au lot) : les trois messages
 * du salon posent en ligne le bleu par défaut de la bibliothèque d'e-mail (`color:#067df7`) sur leur lien
 * « Déplacer ce rendez-vous ». Le châssis 2027 le remet en brique à l'écran (`!important`), mais la règle
 * « bleu » mesure le HTML : elle ne disparaîtra qu'avec la retouche du gabarit `rdv-salon.tsx` (chantier S).
 * Toutes les autres règles sont à zéro pour les 13 noms. Une violation nouvelle rougit.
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
    bleu: ["rdv-salon-confirme", "rdv-salon-rappel-j1", "rdv-salon-rappel-j2"],
    reseauHorsLinkedin: [],
    titreEtLangue: [],
    opposition: [],
    budgetLiens: [],
    objetTrop60: [],
    objetDiagnosticIA: [],
  },
};
