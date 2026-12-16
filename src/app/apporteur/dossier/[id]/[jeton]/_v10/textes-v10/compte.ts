/** Textes de « Mon compte » V10 (E-15). Tous les textes visibles de l'écran vivent ici. */
export const TEXTES_COMPTE_V10 = {
  titre: "Mon compte",
  intro: "Vos documents, vos pièces et votre compte bancaire, au même endroit.",
  contrat: {
    titre: "Mon contrat",
    signe: "Votre contrat est signé par les deux parties.",
    absent: "Votre contrat signé sera disponible ici dès qu'il aura été signé.",
    telecharger: "Télécharger le contrat",
  },
  avenants: {
    titre: "Mes avenants",
    aucun: "Aucun avenant en attente.",
    propose: "Un avenant vous attend. Vous pouvez l'accepter ou le décliner.",
    repondre: "Lire l'avenant et répondre",
  },
  pieces: {
    titre: "Mes pièces",
    phrase: "Déposez ici les documents qui vous sont demandés.",
    aucune: "Aucune pièce n'est demandée pour le moment.",
  },
  compteBancaire: {
    titre: "Mon compte bancaire",
    absent: "Aucun compte bancaire n'est enregistré pour le moment.",
  },
  photo: {
    titre: "Ma photo",
    phrase: "Une seule photo, partout : espace, page publique, visuels des réseaux.",
    action: "Modifier ma photo",
  },
  page: {
    titre: "Ma page sur le site",
    phrase: "Votre page publique : prénom, ville si vous le souhaitez, secteurs.",
    action: "Ouvrir ma page",
  },
  affichage: {
    titre: "Affichage",
    phrase:
      "Les animations suivent le réglage de votre appareil. Vous pouvez aussi les couper ici, pour cette visite seulement.",
    couper: "Couper les animations",
  },
  securite: {
    titre: "Sécurité",
    phrase:
      "Coupe tous les liens déjà envoyés. Un nouveau lien vous est envoyé par e-mail sur demande.",
    ouvrir: "Se déconnecter",
    question: "Se déconnecter ?",
    explication: "Tous vos liens d'accès seront coupés.",
    confirmer: "Me déconnecter",
  },
  telephone: {
    titre: "Téléphone d'affichage",
    phrase: "Le numéro montré sur votre page publique.",
  },
  emails: {
    titre: "Mes préférences d'e-mails",
    phrase: "Choisir les messages que vous recevez.",
  },
  bientot: "Bientôt disponible",
  documents: {
    titre: "Mes documents",
    phrase: "Tout ce que nous vous avons remis.",
    avenantSigne: "Preuve d'acceptation de l'avenant",
  },
  donnees: {
    titre: "Mes données personnelles",
    phrase: "Ce que nous gardons sur vous, et comment le demander ou le faire effacer.",
    acces: {
      titre: "Accès",
      texte:
        "Vous pouvez demander une copie des données que nous gardons sur vous : identité, entreprises déclarées, commissions, documents remis.",
    },
    suppression: {
      titre: "Suppression",
      texte:
        "Vous pouvez demander l'effacement de vos données. Nous le traitons à la main, sauf ce que la loi nous oblige à garder (factures, contrat signé).",
    },
    durees: {
      titre: "Durées de conservation",
      comptable: (ans: number) =>
        `Factures, relevés et contrat signé : ${ans} ans après la clôture de l'exercice.`,
      contrat: (ans: number) =>
        `Pièce d'identité et RIB après la fin du contrat : au plus tard ${ans} ans.`,
      refuse: (mois: number) => `Dossier refusé : ${mois} mois après le refus.`,
      inactif: (mois: number) => `Dossier jamais signé et inactif : ${mois} mois sans activité.`,
    },
    demander: "Faire une demande sur mes données",
    politique: "Lire la politique de confidentialité",
  },
  lectureSeule: "Vue de l'équipe : en lecture seule.",
} as const;
