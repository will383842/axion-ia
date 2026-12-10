/** Textes de l'écran « Pour moi » (E-18). Tous les textes visibles de l'écran vivent ici. */
import type { EtatMaPageWeb } from "../pour-moi/lecture-ma-page-web";

export const TEXTES_POUR_MOI = {
  titre: "Pour moi",
  phrase: "Ce qui vous aide à vous faire connaître et à bien travailler avec Axion-IA.com.",
  depuis: (moisAnnee: string) => `avec Axion-IA.com depuis ${moisAnnee}`,
  maPage: {
    titre: "Ma page web",
    action: "Ouvrir ma page web",
    /** L'état est toujours écrit (jamais la couleur seule). Aucun texte ne promet une validation par l'apporteur. */
    etats: {
      a_remplir: "À remplir",
      agents_preparent: "Nos agents préparent votre page",
      validation_axion: "En cours de validation par Axion-IA.com",
      en_ligne: "En ligne",
      retiree: "Retirée",
    } satisfies Record<EtatMaPageWeb, string>,
  },
  reseaux: {
    titre: "Mes réseaux",
    phraseKit: "Des images et des textes prêts à publier sur vos réseaux.",
    actionKit: "Ouvrir mon kit",
    titreOutils: "Mes outils en ligne",
    phraseOutils: "Bannières, signature d'e-mail et textes prêts à copier.",
    actionOutils: "Ouvrir mes outils",
  },
  former: {
    titre: "Me former",
    phrase: "Des documents pour vous seul, à lire à votre rythme.",
    guide: "Guide de démarrage",
    guideFormat: "PDF",
    fiche: "Fiche à lire",
    ouvrir: "Ouvrir",
  },
  compte: {
    titre: "Mon compte",
    phrase: "Vos informations, vos documents et votre compte bancaire.",
    action: "Ouvrir mon compte",
  },
  aide: {
    titre: "Aide",
    phrase: "Une question ? Nous vous répondons.",
    action: "Ouvrir l'aide",
  },
} as const;
