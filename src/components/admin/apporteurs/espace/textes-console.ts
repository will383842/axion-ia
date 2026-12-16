// Textes de l'entrée console « Voir son espace » (« voir en tant que », 2026-12-11).

export const MOTIF_REFUS_EMPRUNT =
  "« Voir son espace » ouvre l'espace de l'apporteur comme s'il s'agissait de lui : c'est réservé aux administrateurs (super-administrateur, administrateur).";

export const TEXTES_OUVERTURE = {
  titre: (nom: string) => `Voir l'espace de ${nom} comme lui`,
  essai:
    "Dossier d'essai : vous verrez ses vrais écrans et tout sera actif, comme pour lui (enregistrer, déclarer, signer, publier).",
  reel: "Vous verrez ses vrais écrans, avec les liens actifs : téléchargements, aperçus et navigation sont libres. Ce qui modifie son dossier, envoie un e-mail, déclare une entreprise, signe ou publie est bloqué ; « Agir comme lui », dans le bandeau, le permet après confirmation, et chaque action est inscrite au journal à votre nom. Signer le contrat ou répondre à un avenant reste toujours réservé à l'apporteur lui-même.",
  duree:
    "Session de 30 minutes, prolongeable, liée à votre compte. Son lien personnel n'est ni affiché ni modifié, aucun e-mail ne part. L'ouverture est inscrite au journal.",
  ouvrir: "Ouvrir son espace",
  retour: "Retour à la fiche",
} as const;
