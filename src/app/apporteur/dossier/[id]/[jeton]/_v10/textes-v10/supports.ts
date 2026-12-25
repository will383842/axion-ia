/**
 * Textes de « Pour mes clients » (E-08), des fiches (E-09) et de la carte de visite (E-10), nouveau design.
 * Aucun point d'exclamation, aucun décompte, aucun prix, « Axion-IA.com » en entier. Les titres des fiches
 * viennent du catalogue, jamais d'ici.
 */
export const TEXTES_SUPPORTS = {
  titre: "Pour mes clients",
  intro: "Ce que vous imprimez ou envoyez à un client.",
  ancres: {
    fiches: "Les fiches",
    carte: "Ma carte de visite",
    imprimer: "Bien imprimer",
    outils: "Mes outils de communication",
  },
  recherche: { libelle: "Chercher une fiche", exemple: "journée, formation, audit…", bouton: "OK" },
  vedette: {
    titre: "La fiche la plus remise",
    phrase: "Prête à imprimer, votre nom et votre QR code sont déjà dessus.",
    imprimer: "Imprimer",
    avis: "Ouverture du PDF pour impression",
  },
  fichesTitre: "Les fiches à remettre",
  fichesPhrase: "Choisissez la fiche, regardez l'aperçu, ouvrez le PDF.",
  ouvrirPdf: "Ouvrir le PDF",
  vide: (q: string) =>
    `Aucune fiche ne correspond à « ${q} ». Essayez « journée », « formation » ou « audit ».`,
  voirToutes: "Voir toutes les fiches",
  aucuneFiche: "Aucune fiche n'est encore disponible. Revenez dans quelques jours.",
  presentations: {
    titre: "Présentations à montrer",
    phrase: "Un support à ouvrir devant un dirigeant.",
    bientot: "Bientôt",
  },
  kit: { phrase: "Pour présenter votre activité sur vos réseaux." },
  carte: {
    titre: "Ma carte de visite",
    phrase: "Aperçu recto et verso, PDF prêts à imprimer.",
    sansPhoto:
      "Votre carte porte votre nom, votre fonction et vos coordonnées. Elle n'a pas de photo.",
    recto: "Recto",
    verso: "Verso",
    apercu: "Aperçu de la carte",
    mentionTitre: "Accord de la mention",
    mentionAide: "Choisissez l'accord qui vous convient, puis mettez l'aperçu à jour.",
    mentionM: "Au masculin",
    mentionF: "Au féminin",
    mentionMaj: "Mettre l'aperçu à jour",
    mentionVerrou: "Votre mention suit celle de votre page.",
    telecharger: "Télécharger ma carte",
    pdfAide:
      "Une seule carte de 85 × 55 mm, avec 1,5 mm de fond perdu, en haute qualité d'impression.",
    recto_pdf: "Recto",
    verso_pdf: "Verso",
    complet_pdf: "Recto et verso",
    guide: "Faire imprimer mes cartes",
    guideEtapes: [
      "Téléchargez le PDF « recto et verso ».",
      "Ouvrez le site de l'imprimeur de votre choix.",
      "Choisissez le format carte de visite, 85 × 55 mm, recto verso.",
      "Déposez le PDF sans le modifier.",
      "Vérifiez l'aperçu : nom, téléphone, e-mail et QR code ne doivent pas être coupés, puis validez.",
    ],
  },
  imprimer: {
    titre: "Bien imprimer",
    conseils: [
      "Papier A4 blanc de 90 g ou plus, impression couleur, « taille réelle ».",
      "Pour une carte : papier mat ou satiné de 350 g environ, sans vernis sur le QR code.",
      "Demandez une épreuve papier et scannez le QR code avec votre téléphone avant d'imprimer en nombre.",
    ],
  },
} as const;
