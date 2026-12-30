// [DEM-1e] Les textes de la rubrique « Demandes reçues », en un seul endroit (lu par les gardes).
// Ils décrivent ce que fait Axion-IA.com et à quelle heure ; la fenêtre est une possibilité offerte,
// jamais une obligation. « Axion-IA.com » partout (règle d'or).

export const TEXTES_DEMANDES = {
  titre: "Demandes reçues",
  enteteRecue:
    "Quand une entreprise écrit depuis votre page, sa demande arrive ici et vous recevez un e-mail.",
  // Ancien régime (equipe.fenetre_rappel seul) : aucun bouton « Je prends cette demande ».
  enteteFenetre:
    "Vous pouvez rappeler le client vous-même jusqu'à l'heure indiquée sur la demande. Ensuite, Axion-IA.com s'en occupe.",
  // Régime appel (carte « Je prends ») : remplace les deux autres, qui se contredisent avec le bouton.
  enteteAppel: "Appuyez sur « Je prends », puis appelez le client avant l'heure indiquée.",
  // Régime offre de priorité (equipe.garde_demandes) : le bouton existe.
  enteteOffre:
    "Vous avez jusqu'à l'heure indiquée sur chaque demande pour la prendre : touchez « Je prends cette demande » et elle est pour vous. Après cette heure, Axion-IA.com s'en occupe.",
  entetePasObligation: "C'est une possibilité, pas une obligation : rien ne vous est demandé.",
  // Régime appel actif : remplace la ligne ci-dessus, qui se lit mal juste après « Appuyez sur « Je prends » ».
  entetePasObligationAppel:
    "Vous pouvez aussi ne rien faire : Axion-IA.com appelle le client à l'heure indiquée.",
  recue: (jour: string, heure: string) => `Message reçu le ${jour} à ${heure}`,

  fenetreDebut: "Si vous le souhaitez, vous pouvez rappeler ce client vous-même jusqu'à ",
  fenetreFin: ". Ensuite, Axion-IA.com le rappelle.",
  encore: (duree: string) => `(encore ${duree})`,
  axionRappelle:
    "Axion-IA.com rappelle ce client. Vous pouvez toujours le joindre si vous le souhaitez : indiquez-le ici pour éviter un double appel.",
  // Demande reprise : plus de coordonnées ni de bouton.
  axionOccupe: "Axion-IA.com s'occupe de cette demande.",
  axionARappele: (jjmm: string) => `Axion-IA.com a rappelé ce client le ${jjmm}.`,
  personneARappele: (jjmm: string, heure: string) =>
    `Vous avez indiqué avoir rappelé ce client le ${jjmm} à ${heure}. Axion-IA.com ne le rappelle pas.`,
  suivie: "Axion-IA.com s'occupe de cette demande.",

  bouton: "J'ai parlé au client",
  essai: "J'ai essayé, pas de réponse",
  confirmer: (entreprise: string) =>
    `Vous confirmez avoir parlé à ${entreprise} (pas seulement laissé un message) ?`,
  confirmerOui: "Oui, je lui ai parlé",
  annuler: "Annuler",
  pasDeReponse: "Pas de réponse ? Cliquez sur « J'ai essayé, pas de réponse », pas sur celui-ci.",
  essaiNote: (jjmm: string, heure: string) =>
    `Noté : vous avez essayé le ${jjmm} à ${heure}. Axion-IA.com rappellera le client.`,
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
  // Retour d'un geste (`?geste=`) : une phrase par code de la liste fermée.
  gestes: {
    geste_refuse: "Votre geste n'a pas été enregistré. Réessayez dans un instant.",
    essai_refuse: "Votre geste n'a pas été enregistré. Réessayez dans un instant.",
    geste_indisponible: "Cette fonction n'est pas disponible.",
    geste_emprunt: "Cette action doit être faite par l'apporteur lui-même.",
    rappel_enregistre: "Votre choix est enregistré.",
    rappel_echec: "Votre choix n'a pas été enregistré. Réessayez dans un instant.",
  },
} as const;
