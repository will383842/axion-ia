// Les textes de « Mes supports » (le hub en familles visibles). Phrases courtes, aucun « ! »,
// « Axion-IA.com » en entier. Les fiches elles-mêmes viennent du catalogue, jamais d'ici.

export const MES_SUPPORTS = {
  titre: "Mes supports",
  intro:
    "Choisissez selon ce que vous voulez faire : vous présenter, parler d'un sujet, ou vous aider.",
  /** Les familles de fiches, dans l'ordre : une ancre, un titre, un sous-titre d'une ligne. */
  familles: {
    "Me présenter": {
      ancre: "me-presenter",
      sousTitre: "Pour faire connaître Axion-IA.com dès le premier contact.",
    },
    "Parler d'un sujet": {
      ancre: "parler-d-un-sujet",
      sousTitre: "Une fiche par thème, à remettre quand la conversation y vient.",
    },
    "Après un échange": {
      ancre: "apres-un-echange",
      sousTitre: "Un petit mot à laisser derrière vous.",
    },
    "Pour moi": {
      ancre: "pour-moi",
      sousTitre: "À garder pour vous, jamais à remettre à un client.",
    },
  },
  pastilles: { imprimer: "À imprimer" },
  rechercheLibelle: "Chercher une fiche",
  rechercheExemple: "journée, formation, audit…",
  rechercheBouton: "OK",
  /** Sous le titre du hub : ce que portent les fiches à remettre. */
  remettreAide: "Votre nom, votre téléphone et votre QR code sont déjà sur chaque fiche.",
  pourVousSeul: "Pour vous seul",
  imprimerTitre: "À imprimer",
  imprimerAide:
    "Vos cartes de visite et vos fiches, prêtes pour un imprimeur ou pour votre imprimante.",
  quand: "Quand :",
  pourQui: "Pour qui :",
  telecharger: "Télécharger le PDF",
  ouvrir: "Ouvrir",
  /**
   * « Mes outils en ligne » : gardé. Signature d'e-mail, visuels de publication, textes à publier et logo n'existent
   * ni dans « Mon kit réseaux » (images par réseau, descriptif) ni dans « Ma page web ». Même format que les fiches.
   */
  outils: {
    titre: "Mes outils en ligne",
    pourQui: "Vous seul",
    quand: "Pour publier, ou signer vos e-mails, aux couleurs d'Axion-IA.com.",
    format: "Page de votre espace",
  },
  carteResume: "Ma carte de visite",
  carteAide: "À commander une fois, à donner partout.",
  imprimerChezMoiTitre: "Imprimer chez moi",
  imprimerChezMoi:
    "Papier A4 blanc de 90 g ou plus, impression couleur, « taille réelle » (pas « ajuster à la page »).",
  vide: (q: string) =>
    `Aucune fiche ne correspond à « ${q} ». Essayez « journée », « formation » ou « audit ».`,
  voirToutes: "Voir toutes les fiches",
  aucuneFiche: "Aucune fiche n'est encore disponible. Revenez dans quelques jours.",
  aide: "Une question ? Écrivez-nous depuis « Aide ».",
  bientot: { titre: "Mes supports", texte: "Bientôt disponible. Revenez dans quelques jours." },
} as const;
