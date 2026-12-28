/**
 * Challenges d'apporteurs — les LIBELLÉS FIXES de l'affiche (intertitres et liens), partagés par
 * le composant de l'espace et la page A4 pour qu'ils disent la même chose. Pur : aucune donnée,
 * aucun texte qui dépende d'un challenge (tout ce qui varie vient de `modeleAffiche`).
 */
export const LIBELLES_AFFICHE = {
  condition: "La condition",
  calendrier: "Le calendrier",
  bonASavoir: "Bon à savoir",
  lienReglement: "Lire le règlement",
  lienA4: "Version à imprimer (A4)",
  ouvrirPdf: "Ouvrir le PDF",
  telechargerPdf: "Télécharger",
  lienPageWeb: "Version page web (secours)",
  avenir: "À venir",
  aucun: "Aucun challenge en cours.",
  indisponible: "Momentanément indisponible.",
  aideImpression: "Pour l'imprimer ou l'enregistrer en PDF : menu Imprimer de votre navigateur",
  question: "Une question ?",
  contact: "contact@axion-ia.com",
} as const;

/** Le montant du modèle (« 2 000 € HT ») coupé en chiffre et mention « HT ». */
export function separerMontant(montant: string): { valeur: string; mention: string } {
  const m = /^(.*?)\s*(HT)$/.exec(montant);
  return m ? { valeur: m[1]!, mention: m[2]! } : { valeur: montant, mention: "" };
}
