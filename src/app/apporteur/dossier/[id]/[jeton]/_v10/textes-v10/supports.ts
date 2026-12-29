/**
 * Textes de « Pour mes clients » (E-08), des fiches (E-09) et de la carte de visite (E-10), nouveau design.
 * Aucun point d'exclamation, aucun décompte, aucun prix, « Axion-IA.com » en entier. Les titres des fiches
 * viennent du catalogue, jamais d'ici.
 */
import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";

import { MES_SUPPORTS } from "../../_vues/textes-mes-supports";

export const TEXTES_SUPPORTS = {
  titre: "Mes supports",
  intro: "Ce que vous remettez à vos clients, et ce qui est pour vous.",
  ancres: {
    pourMoi: "Pour moi",
    reseaux: KIT_RESEAUX.famille.pastille,
    fiches: "Pour mes clients",
    carte: "Ma carte de visite",
    imprimer: "Bien imprimer",
    outils: "Mes outils de communication",
  },
  onglets: { fiches: "Fiches", carte: "Ma carte", pourMoi: "Pour moi", imprimer: "Imprimer" },
  recherche: { libelle: "Chercher une fiche", exemple: "journée, formation, audit…", bouton: "OK" },
  vedette: {
    titre: "La fiche la plus remise",
    phrase: "Prête à imprimer, votre nom et votre QR code sont déjà dessus.",
    imprimer: "Imprimer",
    avis: "Ouverture du PDF pour impression",
  },
  fichesTitre: "Pour mes clients",
  fichesPhrase: "Les fiches à remettre : choisissez la fiche, regardez l'aperçu, ouvrez le PDF.",
  ouvrirPdf: "Ouvrir le PDF",
  voirCarte: "Voir ma carte",
  maPhoto: "Ma photo",
  tousMesReseaux: "Tous mes réseaux",
  vide: (q: string) =>
    `Aucune fiche ne correspond à «\u00a0${q}\u00a0». Essayez «\u00a0journée\u00a0», «\u00a0formation\u00a0» ou «\u00a0audit\u00a0».`,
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
    etapes: MES_SUPPORTS.commanderFichesEtapes,
    journeeIa: MES_SUPPORTS.commanderFichesJourneeIa,
  },
  flyers: {
    format: "Flyer A4, recto verso",
    apercu: "Aperçu à mon nom",
    verso: "Verso",
    sansTelephone:
      "Ce flyer porte votre numéro de téléphone, qui manque à votre dossier. Écrivez-nous pour l'ajouter.",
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
      "Téléchargez le PDF «\u00a0recto et verso\u00a0».",
      "Ouvrez le site de l'imprimeur de votre choix.",
      "Choisissez le format carte de visite, 85 × 55 mm, recto verso.",
      "Déposez le PDF sans le modifier.",
      "Vérifiez l'aperçu : nom, téléphone, e-mail et QR code ne doivent pas être coupés, puis validez.",
    ],
  },
  imprimer: {
    titre: "Bien imprimer",
    conseils: [
      // Les mots de l'espace actuel (fiche A4 ou A5), avec le nom du lien de cet écran.
      MES_SUPPORTS.imprimerChezMoi.replace("Télécharger le PDF", "Ouvrir le PDF"),
      "Pour une carte : papier mat ou satiné de 350 g environ, sans vernis sur le QR code.",
      "Demandez une épreuve papier et scannez le QR code avec votre téléphone avant d'imprimer en nombre.",
    ],
  },
} as const;
