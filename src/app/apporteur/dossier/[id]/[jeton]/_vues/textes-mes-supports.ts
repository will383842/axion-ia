// Les textes de « Mes supports » (le hub à trois familles). Phrases courtes, aucun « ! »,
// « Axion-IA.com » en entier. Les fiches elles-mêmes viennent du catalogue, jamais d'ici.

export const MES_SUPPORTS = {
  titre: "Mes supports",
  intro: "Ce que vous remettez, ce qui vous aide, ce que vous imprimez.",
  pastilles: { remettre: "À remettre", pourMoi: "Pour moi", imprimer: "À imprimer" },
  rechercheLibelle: "Chercher une fiche",
  rechercheExemple: "journée, formation, audit…",
  rechercheBouton: "OK",
  remettreTitre: "À remettre à un client",
  remettreAide: "Votre nom, votre téléphone et votre QR code sont déjà sur chaque fiche.",
  pourMoiTitre: "Pour moi",
  pourMoiAide: "À garder pour vous, à ne pas remettre aux clients.",
  pourVousSeul: "Pour vous seul",
  imprimerTitre: "À imprimer",
  imprimerAide:
    "Vos cartes de visite et vos fiches, prêtes pour un imprimeur ou pour votre imprimante.",
  quand: "Quand :",
  pourQui: "Pour qui :",
  telecharger: "Télécharger le PDF",
  ouvrir: "Ouvrir",
  guide: {
    titre: "Guide de démarrage",
    quand: "Une fois, pour tout comprendre.",
    format: "PDF",
  },
  outils: {
    titre: "Mes outils en ligne",
    quand: "Pour parler d'Axion-IA.com sur vos réseaux.",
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
