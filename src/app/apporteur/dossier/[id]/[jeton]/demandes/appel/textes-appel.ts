// Textes de la carte « appel réel ». Peu de mots, aucune formule de pression : « vous pouvez », jamais de sanction.
// « Axion-IA.com » écrit en entier. Lus par le propriétaire avant mise en ligne.

export const TEXTES_APPEL = {
  titre: (jour: string, heure: string) => `Demande reçue le ${jour} à ${heure}`,
  test: "Demande d'essai. Aucun client réel.",

  offre: "Une entreprise attend un appel.",
  faitsSource: "D'après les informations reçues. À vérifier avec le client.",
  faitsAbsents: "Les détails s'affichent quand vous prenez la demande.",
  delaiJusqua: (quand: string) => `Jusqu'à ${quand}`,
  delaiDans: (duree: string) => `dans ${duree}`,
  sansReponse: "Sans réponse de votre part, Axion-IA.com l'appelle.",
  jePrends: "Je prends",

  prisLigne: (avant: string) => `C'est à vous. Appelez le client avant ${avant}.`,
  jaiParle: "J'ai parlé au client",
  appeler: "Appeler",
  jaiEssaye: "J'ai essayé, pas de réponse",

  essai1: (fin: string) => `Essai noté. Vous avez jusqu'à ${fin}.`,
  essai1Autre: (finInitiale: string) =>
    `Vous pourrez noter un autre essai à partir de ${finInitiale}.`,
  essai2: (fin: string) =>
    `Deuxième essai noté. Vous avez jusqu'à ${fin}. Ensuite, Axion-IA.com appelle le client.`,
  messageEnvoye: (date: string) => `Message envoyé le ${date}.`,
  rendezVous: (date: string) =>
    `Le client a pris rendez-vous avec Axion-IA.com le ${date}. Si vous lui avez parlé, notez-le ici.`,

  contactReservee: (faitLe: string, jusqua: string) =>
    `C'est noté. Vous avez parlé au client le ${faitLe}. L'entreprise est réservée pour vous jusqu'au ${jusqua}.`,
  contactFiche:
    "C'est noté. Axion-IA.com complète la fiche de l'entreprise. Rien à faire de votre côté.",
  contactATrancher: "C'est noté. Axion-IA.com regarde cette demande et vous répond.",
  uneErreur: "Une erreur ? Écrivez-nous.",

  tropTard: "Trop tard : l'heure est passée. Axion-IA.com appelle le client.",
  tropTardAutres: "Cela ne change rien pour vos autres demandes.",
  tropTardPrise: "Vous avez parlé au client ? Écrivez-nous.",
  repriseEquipe: "Axion-IA.com s'occupe de cette demande.",
  dejaPrise: "Cette demande est déjà prise.",
  pause: "Une demande est arrivée. Axion-IA.com s'en occupe pendant votre pause.",
  nonPrenable: "Cette demande ne peut pas être prise ici. Axion-IA.com s'en occupe.",

  etatNom: {
    offre: "À prendre",
    pris: "À vous",
    essai: "Essai noté",
    contact: "Client joint",
    trop_tard: "Terminée",
    reprise_equipe: "Pris en charge par Axion-IA.com",
    deja_prise: "Déjà prise",
    pause: "Pause",
    inconnu: "Pris en charge par Axion-IA.com",
    non_prenable: "Pris en charge par Axion-IA.com",
  },

  fait: {
    pris: "C'est à vous. Voici les coordonnées du client.",
    essai: (fin: string) => `Essai noté. Vous avez jusqu'à ${fin}.`,
    contact: "C'est noté, merci.",
    message: "Message envoyé au client.",
    deja: "Déjà enregistré.",
  },
  refus: {
    essaiTropTot: (finInitiale: string) =>
      `Vous pourrez noter un autre essai à partir de ${finInitiale}.`,
    essaisEpuises: (fin: string) =>
      `Vos deux essais sont notés. Axion-IA.com appelle le client après ${fin}.`,
    saisie: "Il manque une réponse. Ouvrez la fiche et complétez-la.",
    emprunt: "Action impossible depuis cette vue.",
    indisponible: "Cela n'a pas été enregistré. Réessayez dans un instant.",
    conflit: "Axion-IA.com regarde cette demande et vous répond.",
  },
} as const;
