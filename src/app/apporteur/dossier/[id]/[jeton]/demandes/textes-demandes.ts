// [DEM-1e] Les textes de la rubrique « Demandes reçues », en un seul endroit (lu par les gardes).
// Ils décrivent ce que fait Axion-IA.com et à quelle heure ; la fenêtre est une possibilité offerte,
// jamais une obligation. « Axion-IA.com » partout (règle d'or).

export const TEXTES_DEMANDES = {
  titre: "Demandes reçues",
  enteteRecue:
    "Quand une entreprise écrit depuis votre page, sa demande arrive ici et vous recevez un e-mail.",
  enteteFenetre:
    "Si vous le souhaitez, vous pouvez rappeler le client vous-même dans les 4 heures ouvrées qui suivent (du lundi au vendredi, de 9 h à 19 h). Ensuite, Axion-IA.com le rappelle.",
  entetePasObligation: "C'est une possibilité, pas une obligation : rien ne vous est demandé.",
  recue: (jour: string, heure: string) => `Message reçu le ${jour} à ${heure}`,

  fenetreDebut: "Si vous le souhaitez, vous pouvez rappeler ce client vous-même jusqu'à ",
  fenetreFin: ". Ensuite, Axion-IA.com le rappelle.",
  encore: (duree: string) => `(encore ${duree})`,
  axionRappelle:
    "Axion-IA.com rappelle ce client. Vous pouvez toujours le joindre si vous le souhaitez : indiquez-le ici pour éviter un double appel.",
  axionARappele: (jjmm: string) => `Axion-IA.com a rappelé ce client le ${jjmm}.`,
  personneARappele: (jjmm: string, heure: string) =>
    `Vous avez indiqué avoir rappelé ce client le ${jjmm} à ${heure}. Axion-IA.com ne le rappelle pas.`,
  suivie: "Axion-IA.com s'occupe de cette demande.",

  bouton: "J'ai rappelé le client",
  confirmer: (entreprise: string) => `Vous confirmez avoir rappelé ${entreprise} ?`,
  confirmerOui: "Oui, je l'ai rappelé",
  annuler: "Annuler",
  sousBouton:
    "Ce clic évite un double appel. Ce n'est pas une déclaration : pour que l'entreprise vous soit attribuée, déclarez-la depuis votre espace.",

  contact: (nom: string) => `Contact : ${nom}`,
  telephone: "Téléphone : ",
  email: "E-mail : ",
  ville: (v: string) => `Ville : ${v}`,
  souhait: "Souhaite, si possible, être rappelé par vous : oui",
  message: (m: string) => `Message : « ${m} »`,

  sansCoordonnees: (jjmm: string) =>
    `Une demande est arrivée le ${jjmm}. Axion-IA.com s'en occupe.`,
  vide: "Aucune demande pour l'instant. Quand une entreprise écrira depuis votre page, vous la verrez ici.",
  erreur: "Vos demandes n'ont pas pu être affichées. Rechargez la page dans un instant.",
  entrepriseSansNom: "Une entreprise",

  accueilLien: "Demandes reçues →",
  accueilEncart: "Une entreprise a écrit depuis votre page.",
  accueilEncartLien: "Voir la demande →",
  retour: "← Retour à l'accueil",
  nonDisponible: "Cette fonction n'est pas disponible.",
  refus: "Cette action n'est pas disponible.",
} as const;

/**
 * Partie B : suivi d'une demande affectée. TEXTES À VALIDER par le propriétaire (voir la description de la PR).
 * Ils ne sont affichés que si `equipe.suivi_demande_page` est allumé ET que la demande est affectée.
 */
export const TEXTES_SUIVI = {
  titre: "Où en est cette entreprise ?",
  priorite: (jour: string, heure: string) =>
    `Si vous le souhaitez, vous avez la priorité pour la rappeler jusqu'à ${jour} à ${heure}. Ce n'est pas une obligation : ne pas la rappeler n'a aucune conséquence.`,
  unSeulGeste:
    "Noter un geste est facultatif. Que vous le notiez ou non, l'entreprise reste réservée pour vous : Axion-IA.com la rappelle.",
  sansCoordonnees:
    "L'entreprise vous est réservée à la date de sa demande. Axion-IA.com lui répond et vous tient informé(e).",
  siretSeulTitre: "Vous connaissez cette entreprise ?",
  siretSeulAide:
    "Indiquez son SIRET (14 chiffres) si vous le connaissez : Axion-IA.com le vérifie. Facultatif ; sinon, Axion-IA.com le complète.",
  siretSeulEnvoi: "Indiquer le SIRET",
  siretRecu: "Le SIRET que vous avez indiqué est reçu : Axion-IA.com le vérifie.",
  gestes: "Ce que vous avez noté",
  rappelPrevu: (jour: string) => `rappel prévu le ${jour}`,
  geste: "Votre geste",
  choix: "Où en êtes-vous ? (facultatif)",
  choixVide: "— Choisir —",
  rappelLabel: "Date du rappel prévu (si vous rappellerez plus tard)",
  noteLabel: "Une note pour vous (280 caractères au plus, facultatif)",
  noteAide:
    "Des faits utiles au suivi seulement : pas d'avis sur la personne, rien sur sa santé, sa vie privée ou ses opinions. Elle est effacée à la fin de votre contrat.",
  siretLabel: "SIRET de l'entreprise (facultatif)",
  siretAide: "Si vous le connaissez. Sinon, Axion-IA.com le complète.",
  enregistrer: "Noter",
  // relecture de la PR 3825, parcours 1 : aucun envoi n'existe vers la personne ; le texte n'en promet aucun.
  alerteInfo:
    "Si aucune suite n'est notée 5 jours ouvrés après le rappel annoncé, l'équipe Axion-IA.com le voit dans sa console. Vous ne recevez pas de message à ce sujet.",
} as const;
