/**
 * Champs vides du groupe G7 (lot L4g) : l'état RÉEL mesuré le 2026-11-17 (détecteur complété après relecture), sans toucher aucun gabarit.
 *
 * Une entrée = `gabarit|charge|motif` : `charge` vaut `vide` (charge `{}`) ou `exemple`
 * (`PAYLOAD_EXEMPLE`) ; `motif` dit ce qui fuit dans le sujet, le corps ou le texte
 * (`undefined`, `null`, `NaN`, `objet`, `salutation-virgule`, `virgule-seule`, `rendu-leve`, `parentheses-vides`, `date-invalide`, `espace-avant-virgule`, `espace-avant-point`, `lien-vide`).
 * Le test exige l'égalité des ensembles : un défaut nouveau rougit, et un défaut corrigé mais
 * encore listé rougit aussi. La liste ne fait que diminuer : la fiche de migration du groupe
 * (S4 à S11) vide ce fichier, et lui seul. Ne jamais y AJOUTER une ligne : corriger le gabarit.
 * Le commentaire en fin de ligne nomme le champ de la charge en cause. Tout défaut vaut pour les
 * deux langues (fr et en) sauf mention contraire. Toute PR qui corrige un gabarit listé retire sa ligne
 * de ce fichier.
 */
export const CHAMPS_VIDES_G7: readonly string[] = [
  "lead-apporteur-recu|vide|lien-vide", // champ : dossierUrl (bouton sans href)
  "lead-apporteur-relance|vide|lien-vide", // champ : dossierUrl (bouton sans href)
  "apporteur-invitation-appel|vide|lien-vide", // champ : calendlyUrl (bouton sans href)
  "apporteur-invitation-relance|vide|lien-vide", // champ : calendlyUrl (bouton sans href)
  // EXCEPTION VOULUE (relecture #2414, point 3) : e-mail de sécurité, il lève sans ses deux liens
  // plutôt que de partir sans moyen de bloquer la demande. Ne pas « corriger » : le gabarit doit lever.
  "apporteur-compte-a-confirmer|vide|rendu-leve", // champs : lienConfirmer, lienBloquer
  // MÊME EXCEPTION VOULUE (changement d'adresse e-mail, plan 2026-12-12, lot 1) : e-mails de sécurité, ils lèvent
  // sans leur lien signé (ou, pour `change`, sans savoir quelle boîte les reçoit) plutôt que de partir sans bouton
  // ou de dire faux. Ne pas « corriger » : le gabarit doit lever.
  "apporteur-email-a-confirmer|vide|rendu-leve", // champ : lienConfirmerEmail
  "apporteur-email-alerte-ancienne|vide|rendu-leve", // champs : lienOpposerEmail, nouveauMasque
  "apporteur-email-change|vide|rendu-leve", // champs : pourAdresse, lienOpposerEmail, nouveauMasque
  // MÊME EXCEPTION VOULUE (règle « appel réel », lot S3) : une charge vide, ancienne ou d'une autre version fait ÉCHOUER
  // le rendu (pas de gabarit de repli, jamais un e-mail aux trous). Ne pas « corriger » : le gabarit doit lever.
  // MÊME EXCEPTION VOULUE (avenant « option d'appel ») : sans la copie de l'avenant accepté, le rendu LÈVE (l'e-mail ne part
  // pas, l'avenant ne prend pas effet). Ne pas « corriger » : le gabarit doit lever.
  "apporteur-avenant-appel-enregistre|vide|rendu-leve", // champ : texteAvenant
  "demande-appel-offre|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-rappel-offre|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-coordonnees|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-rappeler|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-delai-fini|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-reservee|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-reponse|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-attribuee|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-question-declaration|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-decision-declaration|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
  "demande-appel-client-essai|vide|rendu-leve", // champ : v (charge `v: 1` exigée)
];
