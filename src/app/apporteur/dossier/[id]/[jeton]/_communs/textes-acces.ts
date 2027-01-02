/** Textes des écrans d'accès (E-07) du nouveau design. Tous les textes visibles vivent ici. */
export const TEXTES_ACCES = {
  malForme: {
    titre: "Ce lien ne fonctionne pas.",
    phrase:
      "Il est peut-être incomplet, ou votre accès a pris fin. Retrouvez votre espace avec votre adresse e-mail.",
    retrouver: "Retrouver mon espace",
  },
  expire: {
    titre: "Ce lien ne fonctionne plus",
    phrase:
      "Un lien d'espace dure 30 jours, ou jusqu'à la fin du contrat. Recevez-en un nouveau par e-mail.",
    recevoir: "Recevoir le lien de mon espace",
    astuce:
      "Ajoutez votre espace à l'écran d'accueil de votre téléphone : vous le retrouverez en un geste.",
  },
  retrouver: {
    titre: "Retrouvez votre espace",
    phrase: "Saisissez l'adresse e-mail de votre contrat. Nous vous envoyons un lien.",
    deconnecte: "Vous êtes déconnecté. Le lien que vous utilisiez ne fonctionne plus.",
  },
  pasDeMessage: {
    titre: "Pas de message ?",
    phrase:
      "Regardez dans les courriers indésirables. Vérifiez l'adresse de votre contrat. Vous pouvez demander un nouveau lien, ou nous écrire.",
    renvoyer: "Renvoyer le lien",
  },
  limite: {
    titre: "Votre accès est limité.",
    phrase: "Vous pouvez retrouver vos factures, vos relevés et vos documents.",
    factures: "Mes factures et relevés",
  },
  reserve: {
    titre: "Cette page s'ouvre bientôt.",
    phrase: "Cette page s'ouvre quand votre contrat est signé par les deux parties.",
  },
  bientot: {
    titre: "Bientôt disponible.",
    phrase: "Cette rubrique arrive prochainement dans votre espace.",
    accueil: "Retour à l'accueil",
  },
  /** Lien personnel BON, page fermée pour lui : jamais « ce lien ne fonctionne pas ». */
  pageFermee: {
    titre: "Cette page n'est pas ouverte dans votre espace.",
    phrase: "Votre accès fonctionne.",
    accueil: "Retour à l'accueil",
  },
  /** Adresse inconnue sous un lien personnel : la même pour tous, rien n'est lu. */
  inconnue: {
    pastille: "Adresse inconnue",
    titre: "Cette page n'existe pas.",
    phrase: "Vérifiez l'adresse, ou revenez à l'accueil de votre espace.",
    accueil: "Retour à l'accueil",
  },
  nousEcrire: "Nous écrire",
  besoinAide: "Besoin d'aide ?",
} as const;
