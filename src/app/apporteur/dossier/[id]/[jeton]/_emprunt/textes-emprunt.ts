// Les textes du bandeau « Voir en tant que » (espace d'un apporteur emprunté par un administrateur).

export const TEXTES_EMPRUNT = {
  regionLibelle: "Vue administrateur de l'espace",
  sansNom: "cet apporteur",
  titre: (nom: string) => `Vous voyez l'espace de ${nom}`,
  essai: "Dossier d'essai : tout est actif, comme pour cette personne.",
  modeConsultation:
    "Mode consultation : navigation, aperçus et téléchargements sont libres ; ce qui modifie son dossier, envoie un e-mail, déclare une entreprise, signe ou publie est bloqué.",
  modeAction: (nom: string) =>
    `Vous agissez comme ${nom} : chaque action est réelle et inscrite au journal à votre nom. Signer le contrat ou répondre à un avenant reste réservé à ${nom}.`,
  echeance: (heure: string) => `Session valable jusqu'à ${heure}.`,
  prolonger: "Prolonger 30 min",
  quitter: "Quitter",
  revenirConsultation: "Revenir en consultation",
  agirCommeLui: "Agir à sa place",
  confirmation: (nom: string) =>
    `Je confirme agir au nom de ${nom}. Ses données seront réellement modifiées, et chaque action inscrite au journal à mon nom. La signature du contrat et des avenants reste interdite.`,
  agirConfirmer: "Confirmer et agir à sa place",
  actionBloquee: (nom: string) =>
    `Mode consultation : cette action modifierait le dossier réel de ${nom}. Rien n'a été fait. Pour la faire quand même, utilisez`,
} as const;
