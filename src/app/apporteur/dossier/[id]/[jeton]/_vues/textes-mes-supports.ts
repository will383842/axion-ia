// Les textes de « Mes supports » (le hub à trois familles). Phrases courtes, aucun « ! »,
// « Axion-IA.com » en entier. Les fiches elles-mêmes viennent du catalogue, jamais d'ici.

export const MES_SUPPORTS = {
  titre: "Mes supports",
  intro: "Vos fiches, votre carte et vos images, à votre nom, prêtes à télécharger.",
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
  /** Le second bouton d'une fiche à remettre : le fichier prévu pour un imprimeur en ligne (fond perdu 1,5 mm). */
  telechargerImprimeur: "PDF pour l'imprimeur",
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
  carteAide: "Recto et verso, prêts pour l'imprimeur.",
  /** Le bloc replié en bas de page : remise, impression. */
  conseilsTitre: "Conseils",
  imprimerChezMoiTitre: "Imprimer chez moi",
  imprimerChezMoi:
    "Papier blanc de 90 g ou plus au format de la fiche (A4 pour une fiche A4, A5 pour une fiche A5), impression couleur, «\u00a0taille réelle\u00a0» (pas «\u00a0ajuster à la page\u00a0»). Prenez «\u00a0Télécharger le PDF\u00a0».",
  /** Lien d'ancre sous chaque « PDF pour l'imprimeur » : mène au guide ci-dessous (bloc « Conseils », ouvert). */
  commentCommander: "Comment commander\u00a0?",
  /** Le guide « Commander mes fiches » : une fiche = un fichier = un flyer. Aucun prix, aucune promesse de couleur. */
  commanderFichesTitre: "Commander mes fiches",
  commanderFichesIntro: "Cinq étapes, avec n'importe quel imprimeur en ligne.",
  commanderFichesEtapes: [
    "Une fiche, un fichier, un flyer : commandez un flyer par fiche, au format de la fiche (A4, 210 × 297 mm, ou A5, 148 × 210 mm). Le format est écrit sous son titre.",
    "Importez le «\u00a0PDF pour l'imprimeur\u00a0» tel quel, sans le redimensionner ni le recadrer : il porte déjà 1,5 mm de fond perdu de chaque côté, et aucun trait de coupe.",
    "Une seule fiche par fichier : ne réunissez pas plusieurs fiches sur une même feuille. Commandez chaque fiche séparément.",
    "Regardez bien l'aperçu avant de payer : nom, téléphone, QR code, rien ne doit être coupé.",
    "Scannez le QR code d'une épreuve avant de commander en nombre.",
  ],
  /** Ajouté à l'étape 1 seulement quand l'affiche Journée IA est allumée : éteinte, elle ne se mentionne nulle part. */
  commanderFichesJourneeIa: "La fiche La Journée IA a deux pages : commandez-la en recto-verso.",
  vide: (q: string) =>
    `Aucune fiche ne correspond à «\u00a0${q}\u00a0». Essayez «\u00a0journée\u00a0», «\u00a0formation\u00a0» ou «\u00a0audit\u00a0».`,
  voirToutes: "Voir toutes les fiches",
  aucuneFiche: "Aucune fiche n'est encore disponible. Revenez dans quelques jours.",
  aide: "Une question\u00a0? Écrivez-nous depuis «\u00a0Aide\u00a0».",
  bientot: { titre: "Mes supports", texte: "Bientôt disponible. Revenez dans quelques jours." },
} as const;
