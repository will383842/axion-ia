/** Textes de « Mes documents » V10 (E-15). Tous les textes visibles de l'écran vivent ici. */
export const TEXTES_COMPTE_V10 = {
  titre: "Mes documents",
  intro: "Vos documents, vos pièces et votre compte bancaire, au même endroit.",
  demanderContrat: "Le demander",
  factures: "Factures et relevés",
  email: "Mon adresse e-mail",
  contrat: {
    titre: "Mon contrat",
    signe: "Votre contrat est signé, de votre côté comme du nôtre.",
    absent:
      "Votre contrat est signé. Son fichier n'est pas encore dans votre espace : écrivez-nous pour le recevoir.",
    telecharger: "Télécharger le contrat",
    version: (v: string) => `Version signée : ${v}.`,
  },
  avenants: {
    titre: "Mes avenants",
    aucun: "Aucun avenant en attente.",
    propose: "Un avenant vous attend. Vous pouvez l'accepter ou le décliner.",
    repondre: "Lire l'avenant et répondre",
    liste: "Vos avenants acceptés, chacun avec son document.",
    ouvrir: (v: string) => `Ouvrir l'avenant ${v} (PDF)`,
    ouvrirContrat: (v: string) => `Ouvrir le contrat ${v} (PDF)`,
    ouvrirFiche: "Ouvrir la fiche des commissions jointe (PDF)",
    indisponible: "Le document est momentanément indisponible. Réessayez dans quelques minutes.",
    titreAutre: (v: string, date: string) => `Avenant, version ${v} (accepté le ${date})`,
    facultatifPage: "Avenant facultatif : demandes reçues par votre page",
    facultatifAppel: "Avenant facultatif : demandes reçues par votre page, option d'appel",
    accepteLe: (date: string) => `Accepté le ${date}.`,
    relire: "Relire",
    descriptionAutre: (v: string) =>
      `La version ${v} de votre contrat, avec la preuve de votre acceptation.`,
  },
  /** Les raccourcis en haut de « Mes documents » : la page contient plus que des documents. */
  reperes: {
    titre: "Dans cette page",
    contrat: "Mon contrat",
    banque: "Ma banque",
    photo: "Ma photo",
    email: "Mon e-mail",
  },
  pieces: {
    titre: "Mes pièces",
    phrase: "Déposez ici les documents qui vous sont demandés.",
    aucune: "Aucune pièce n'est demandée pour le moment.",
    aRenvoyer: "À renvoyer",
  },
  compteBancaire: {
    titre: "Mon compte bancaire",
    absent: "Aucun compte bancaire n'est enregistré pour le moment.",
    panne:
      "Votre compte bancaire ne s'affiche pas pour le moment. Réessayez dans quelques minutes.",
    /** Le bloc partagé dit « Regardez vos e-mails » sans dire quoi confirmer : ici, on le dit. */
    aConfirmer: {
      titre: "Confirmez votre nouveau compte bancaire",
      ligne: "Nous vous avons écrit. Cliquez sur le bouton de l'e-mail dans les 24 heures.",
    },
  },
  photo: {
    titre: "Ma photo",
    phrase: "Une seule photo, partout\u00a0: espace, page publique, visuels des réseaux.",
    action: "Modifier ma photo",
  },
  page: {
    titre: "Ma page web",
    phrase: "Votre page publique : prénom, ville si vous le souhaitez, secteurs.",
    action: "Ouvrir Ma page web",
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
  documents: {
    titre: "Documents remis",
    phrase: "Tout ce que nous vous avons remis.",
    carteVisite: "Votre carte de visite Axion-IA.com, prête à imprimer.",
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
        "Vous pouvez demander l'effacement de vos données. Nous répondons dans le délai légal d'un mois (prolongeable de deux mois), dans les limites de nos obligations légales : factures et contrat signé sont gardés.",
    },
    durees: {
      titre: "Durées de conservation",
      comptable: (ans: number) =>
        `Factures, relevés et contrat signé : ${ans} ans après la clôture de l'exercice.`,
      autres:
        "Pièces d'identité et RIB : gardées chiffrées le temps de notre relation et des obligations légales et comptables.",
    },
    crm: "Votre contrat et notre logiciel de suivi",
    demander: "Faire une demande sur mes données",
    contacts: "Voir mes demandes de contact",
    politique: "Lire la politique de confidentialité",
  },
  lectureSeule: "Vue de l'équipe : en lecture seule.",
} as const;
