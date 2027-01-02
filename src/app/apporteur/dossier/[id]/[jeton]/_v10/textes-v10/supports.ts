/**
 * Textes de « Pour mes clients » (E-08), des fiches (E-09) et de la carte de visite (E-10), nouveau design.
 * Aucun point d'exclamation, aucun décompte, aucun prix, « Axion-IA.com » en entier. Les titres des fiches
 * viennent du catalogue, jamais d'ici.
 */
import { MES_SUPPORTS } from "../../_vues/textes-mes-supports";

export const TEXTES_SUPPORTS = {
  titre: "Mes supports",
  bandeau: { titre: "Mes", accent: "supports" },
  intro: "Ce que vous remettez à vos clients, et ce qui est pour vous.",
  ancres: {
    pourMoi: "Pour moi",
    reseaux: "Kit réseaux",
    fiches: "Pour mes clients",
    carte: "Ma carte de visite",
    imprimer: "Bien imprimer",
    outils: "Mes outils de communication",
  },
  onglets: { fiches: "Fiches", carte: "Ma carte", pourMoi: "Pour moi", imprimer: "Imprimer" },
  recherche: {
    libelle: "Chercher une fiche",
    exemple: "formation…",
    bouton: "OK",
  },
  vedette: {
    titre: "La plus remise",
    phrase: "À votre nom, avec votre QR code.",
    imprimer: "Imprimer",
    avis: "Ouverture du PDF pour impression",
  },
  fichesTitre: "Pour mes clients",
  fichesPhrase: "Les supports à remettre : choisissez, regardez l'aperçu, ouvrez le PDF.",
  ouvrirPdf: "Ouvrir le PDF",
  voirCarte: "Voir ma carte",
  maPhoto: "Ma photo",
  tousMesReseaux: "Tous mes réseaux",
  vide: (q: string) =>
    `Aucun support ne correspond à «\u00a0${q}\u00a0». Essayez «\u00a0formation\u00a0» ou «\u00a0automatisations\u00a0».`,
  voirToutes: "Voir toutes les fiches",
  aucuneFiche: "Aucune fiche n'est encore disponible. Revenez dans quelques jours.",
  // Mêmes mots que l'espace actuel : repris d'une seule source, jamais recopiés.
  pourMoi: {
    titre: "Pour moi",
    phrase: MES_SUPPORTS.familles["Pour moi"].sousTitre,
    pastille: MES_SUPPORTS.pourVousSeul,
  },
  chezMoi: "Chez moi",
  chezImprimeur: "Chez un imprimeur",
  pdfImprimeur: "Les PDF pour l'imprimeur",
  imprimeur: {
    lien: MES_SUPPORTS.telechargerImprimeur,
    commentCommander: MES_SUPPORTS.commentCommander,
    titre: MES_SUPPORTS.commanderFichesTitre,
    intro: MES_SUPPORTS.commanderFichesIntro,
    etapes: [
      "Un support, un fichier : commandez chaque support seul, en A4 (210 × 297 mm), recto-verso.",
      "Importez le «\u00a0PDF pour l'imprimeur\u00a0» tel quel, sans le redimensionner ni le recadrer : il porte déjà son fond perdu, et aucun trait de coupe.",
      "Un seul support par fichier : ne réunissez pas plusieurs supports sur une même feuille.",
      MES_SUPPORTS.commanderFichesEtapes[3],
      MES_SUPPORTS.commanderFichesEtapes[4],
    ],
  },
  flyers: {
    format: "Flyer A4, recto verso",
    apercu: "Aperçu à mon nom",
    verso: "Verso",
    sansTelephone:
      "Ce flyer porte votre numéro de téléphone, qui manque à votre dossier. Écrivez-nous pour l'ajouter.",
  },
  // Les flyers à remplir (A5 et dépliant) : noms, format annoncé, façon de les faire imprimer.
  a5: {
    noms: {
      "journee-ia": "La Journée IA",
      formations: "Formations IA en entreprise",
      automatisations: "Automatisations",
      audit: "L’audit IA approfondi",
      dirigeants: "Dirigeants\u00a0: tête-à-tête et conférences",
      offres: "Toutes nos offres",
      "apports-ia": "Ce que l’IA apporte",
      "loi-ia": "La loi européenne sur l’IA",
      "prochaine-etape": "La prochaine étape",
      "depliant-offres": "Le dépliant de nos offres",
      tresorerie: "Trésorerie",
      "masse-salariale": "Masse salariale",
      "chiffre-affaires": "Chiffre d’affaires",
      marges: "Marges",
      recrutement: "Recrutement",
      organisation: "Organisation",
      rentabilite: "Rentabilité",
      "clients-perdus": "Clients perdus",
    },
    format: { a5: "A5, recto verso", depliant: "A4 plié en deux" },
    faces: {
      a5: ["Devant", "Dos"],
      depliant: ["Extérieur", "Intérieur"],
    },
    commander: {
      a5: "Commandez en A5 (148 × 210 mm), recto verso.",
      depliant: "Commandez en A4 (297 × 210 mm à plat), recto verso, plié en deux.",
    },
    imprimerChezMoi: "Ouvrez le PDF, puis imprimez-le recto verso, à la taille réelle.",
    parFormat: {
      a5: "Flyers A5\u00a0: 148 × 210 mm, recto verso.",
      depliant: "Dépliant\u00a0: A4 (297 × 210 mm à plat), recto verso, plié en deux.",
      a4: "Autres supports\u00a0: A4 (210 × 297 mm), recto verso.",
    },
  },
  kit: { phrase: "Pour présenter votre activité sur vos réseaux." },
  catalogue: {
    titre: "Le catalogue à votre nom",
    phrase: (pages: number) =>
      `${pages} pages à montrer à vos clients. La dernière page porte votre nom, vos coordonnées et votre QR code.`,
    lire: "Lire",
    imprimer: "Imprimer (A4)",
    faireImprimer: "Faire imprimer",
  },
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
      "Téléchargez le PDF «\u00a0recto et verso\u00a0».",
      "Ouvrez le site de l'imprimeur de votre choix.",
      "Choisissez le format carte de visite, 85 × 55 mm, recto verso.",
      "Déposez le PDF sans le modifier.",
      "Vérifiez l'aperçu : nom, téléphone, e-mail et QR code ne doivent pas être coupés, puis validez.",
    ],
  },
  tiroirs: {
    question: "À qui parlez-vous\u00a0?",
    publics: { entreprise: "Entreprise", association: "Association, mairie" },
    liste: {
      "premiere-rencontre": {
        titre: "Première rencontre",
        phrase: "Le catalogue, ma carte",
        sansCatalogue: "Ma carte, un flyer",
        question: "Que lui laisser\u00a0?",
      },
      probleme: {
        titre: "Un problème",
        phrase: "Argent, ventes, temps",
        question: "Que vous dit cette personne\u00a0?",
      },
      offre: {
        titre: "Une offre",
        phrase: "Journée IA, formations",
        question: "Qu'est-ce qui l'intéresse\u00a0?",
      },
      apres: {
        titre: "Après la Journée IA",
        phrase: "La suite à lui laisser",
        question: null,
      },
    },
    toujours: "Toujours avec vous",
    pourVous: "Pour vous seul",
    retour: "Les supports",
    retourSupport: "Revenir au support",
    devant: "Devant",
    dos: "Dos",
    dire: "Vous pouvez dire",
    suivant: "Support suivant",
    voir: "Voir",
    imprimer: "Imprimer",
    faireImprimer: "Faire imprimer",
    commentCommander: "Comment commander\u00a0?",
    dosDansPdf: "Le dos se trouve dans le PDF, avec «\u00a0Imprimer\u00a0».",
  },
  // Le bouton « Envoyer » : le FICHIER part par le partage du téléphone, jamais une adresse de l'espace.
  envoyer: {
    bouton: "Envoyer",
    preparation: "Préparation…",
    echec: "Le fichier n'est pas prêt. Réessayez.",
    consigne: "À une personne à la fois, quand elle est d'accord.",
    libelle: "Votre message",
    message:
      "Bonjour, voici un document d’Axion-IA.com. Souhaitez-vous que nous en parlions\u00a0?",
    telecharger: "Télécharger",
    copier: "Copier le message",
    copie: "Message copié.",
    copieRefusee: "Le message est sélectionné : copiez-le.",
    sansPartage: "1. Téléchargez. 2. Joignez-le à votre e-mail.",
  },
  // « Bien imprimer » de l'écran en tiroirs, quand le kit à imprimer est éteint.
  impression: {
    etapes: [
      "Commandez chaque support seul, en A4 (210 × 297 mm), recto-verso.",
      "Importez le «\u00a0PDF pour l'imprimeur\u00a0» tel quel, sans le redimensionner ni le recadrer : il porte déjà son fond perdu, et aucun trait de coupe.",
      "Un seul support par fichier : ne réunissez pas plusieurs supports sur une même feuille.",
      MES_SUPPORTS.commanderFichesEtapes[3],
      MES_SUPPORTS.commanderFichesEtapes[4],
    ],
  },
  imprimer: {
    titre: "Bien imprimer",
    conseils: [
      "Ouvrez le PDF, puis imprimez-le en A4, à la taille réelle. Recto-verso pour un flyer.",
      "Pour une carte : papier mat ou satiné de 350 g environ, sans vernis sur le QR code.",
      "Demandez une épreuve papier et scannez le QR code avec votre téléphone avant d'imprimer en nombre.",
    ],
  },
} as const;
