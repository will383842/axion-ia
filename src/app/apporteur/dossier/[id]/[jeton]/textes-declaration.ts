// Les TEXTES de la déclaration d'entreprise (contrat v2 art. 3.2). Vouvoiement, très peu
// de texte, aucun engagement de délai. « e‑mail » porte un trait d'union INSÉCABLE (U+2011).

import {
  LIBELLE_ETAT_DECLARATION,
  type EtatDeclaration,
} from "@/features/apporteurs-reseau/declaration-libelles";

export const TEXTES_DECLARATION = {
  titre: "Déclarer une entreprise",
  ligne: "Tous les champs sont nécessaires, sauf le téléphone.",
  entreprise: "L'entreprise",
  personne: "La personne rencontrée",
  // Contrat 2.6 : l'attribution porte sur l'établissement visité.
  siret: "Numéro SIRET de l'établissement visité (14 chiffres)",
  denomination: "Nom de l'entreprise",
  prenom: "Prénom",
  nomFamille: "Nom",
  fonction: "Poste (fonction dans l'entreprise)",
  email: "E‑mail",
  telephone: "Téléphone (facultatif)",
  // Adresse de l'établissement visité, pré-remplie depuis le registre par le SIRET, modifiable.
  adresseTitre: "L'adresse de l'entreprise",
  adresseRue: "Numéro et rue",
  adresseCodePostal: "Code postal (5 chiffres)",
  adresseVille: "Ville",
  adresseAideRegistre: "Adresse reprise du registre des entreprises : corrigez-la si besoin.",
  adresseAideSaisie: "Écrivez l'adresse de l'établissement visité.",
  dateContact: "Date du contact",
  // Lot 4 : l'e-mail automatique à l'entreprise ne part que si l'apporteur l'a prévenue.
  sansScript: "Pour envoyer ce formulaire, activez JavaScript dans votre navigateur.",
  prevenue: "Je l'ai prévenue qu'Axion-IA.com va lui écrire de ma part",
  prevenueObligatoire: "Cochez la case : prévenez la personne qu'Axion-IA.com va lui écrire.",
  envoyer: "Déclarer cette entreprise",
  envoi: "Envoi…",
  confirmationTitre: "Déclaration reçue",
  confirmationLigne: "Merci. Elle apparaît ci-dessous.",
  // Quand « Vos déclarations » est au-dessus du formulaire : même promesse, bon sens.
  confirmationLigneListeDessus:
    "Merci. Elle apparaît dans « Vos déclarations », plus haut, avec son état.",
  // Lot 4 : seulement quand l'envoi automatique est programmé (interrupteur allumé).
  contactAuto: (prenom: string) =>
    `Nous écrirons à ${prenom} dans les prochaines heures, de votre part.`,
  autre: "Déclarer une autre entreprise",
  listeTitre: "Vos déclarations",
  listeVide: "Aucune déclaration pour le moment.",
  // 2026-10-07 (décision de Will) : ce qui se passe après la déclaration. Aucun délai
  // de réponse promis. La durée vient de `PROTECTION_MOIS` (jamais écrite à la main).
  commentTitre: "Comment ça se passe",
  jusquAu: (date: string) => `jusqu'au ${date}`,
  leDate: (date: string) => `le ${date}`,
  aVousJusquAu: (date: string) => `à vous jusqu'au ${date}`,
  // Contrat 2.3, art. 4.2 : la commission naît de la prestation RÉALISÉE et entièrement payée.
  // Compte à rebours (jours de Paris, calculé côté serveur). Aucune formule de pression.
  resteJours: (n: number, date: string) =>
    `Il reste ${n} ${n > 1 ? "jours" : "jour"} pour un rendez-vous (jusqu'au ${date})`,
  dernierJour: "Dernier jour : un rendez-vous réservé avant minuit compte.",
  // Équipe pas encore répondu : la date et les jours dus par le contrat, au conditionnel.
  siAVous: (date: string) => `si la réservation vous revient, elle court jusqu'au ${date}`,
  siAVousResteJours: (n: number, date: string) =>
    `si la réservation vous revient, il reste ${n} ${n > 1 ? "jours" : "jour"} (jusqu'au ${date})`,
  siAVousDernierJour: "si la réservation vous revient, c'est le dernier jour",
  protegeeDepuis: (date: string) => `depuis le ${date}`,
  // Rendez-vous pris et pas encore validé (N8) : remplace le compte à rebours.
  rendezVousPris: "Rendez-vous pris",
  prestationEnAttente: "Prestation commandée, en attente de réalisation",
  prestationRealisee: (date: string) => `Prestation réalisée le ${date}`,
  // Annexe 1, A1.7 : produit hors grille, qualifié dans les soixante jours de l'encaissement.
  horsGrille:
    "Prestation hors grille de commissions : sa commission vous est indiquée par écrit dans les soixante jours de l'encaissement.",
} as const;

/**
 * UNE seule phrase d'état pour « Vos déclarations » ET « Mes commissions » : « Réservée jusqu'au … »,
 * « Terminée le … », « Protégée …, à vous jusqu'au … » (jamais « Expirée jusqu'au »). `formatDate` est
 * le format de date de l'écran ; `valideeLe` (facultatif) s'ajoute à « Protégée » sans répéter le mot.
 */
export function texteEtat(
  etat: EtatDeclaration,
  jusquAu: Date | null,
  formatDate: (d: Date) => string,
  valideeLe?: Date | null,
): string {
  const T = TEXTES_DECLARATION;
  const base = LIBELLE_ETAT_DECLARATION[etat];
  if (jusquAu === null || jusquAu === undefined) return base;
  const d = formatDate(jusquAu);
  if (etat === "terminee" || etat === "expiree") return `${base} ${T.leDate(d)}`;
  if (etat === "validee")
    return `${valideeLe ? `${base} ${T.protegeeDepuis(formatDate(valideeLe))}` : base}, ${T.aVousJusquAu(d)}`;
  if (etat === "a_l_etude") return `${base} · ${T.siAVous(d)}`;
  return `${base} ${T.jusquAu(d)}`;
}

/** Seuil (jours) à partir duquel la pastille « Réservée » passe à l'orange (jetons de la charte). */
export const SEUIL_PASTILLE_ORANGE_JOURS = 10;

/**
 * Phrase d'état d'une déclaration « Réservée » avec son compte à rebours : « Réservée · Il reste N
 * jours pour un rendez-vous (jusqu'au …) », ou, le dernier jour, la phrase du dernier jour.
 * Sans `joursRestants` (autre état, date inconnue) : la phrase d'état habituelle.
 */
export function texteEtatAvecReste(
  etat: EtatDeclaration,
  jusquAu: Date | null,
  joursRestants: number | null | undefined,
  formatDate: (d: Date) => string,
  rendezVousPris?: boolean,
): string {
  const T = TEXTES_DECLARATION;
  if (etat === "reservee" && rendezVousPris)
    return `${LIBELLE_ETAT_DECLARATION.reservee} · ${T.rendezVousPris}`;
  if (etat === "reservee" && jusquAu && typeof joursRestants === "number") {
    const base = LIBELLE_ETAT_DECLARATION.reservee;
    return joursRestants === 0
      ? `${base} · ${T.dernierJour}`
      : `${base} · ${T.resteJours(joursRestants, formatDate(jusquAu))}`;
  }
  if (etat === "a_l_etude" && jusquAu && typeof joursRestants === "number") {
    const base = LIBELLE_ETAT_DECLARATION.a_l_etude;
    return joursRestants === 0
      ? `${base} · ${T.siAVousDernierJour}`
      : `${base} · ${T.siAVousResteJours(joursRestants, formatDate(jusquAu))}`;
  }
  return texteEtat(etat, jusquAu, formatDate);
}
