/**
 * Avenant n° 2 au contrat d'apporteur : récompenses en nature (LOT 5c).
 * Texte seul : aucun branchement dans l'application. Validé par Will le 10/12/2026.
 */
export type ArticleAvenant = {
  readonly numero: number;
  readonly titre: string;
  readonly texte: string;
};

export const AVENANT_RECOMPENSES: readonly ArticleAvenant[] = [
  {
    numero: 1,
    titre: "Modification de l'article 4.1",
    texte:
      "L'article 4.1 est remplacé par : « La rémunération de l'Apporteur est constituée (i) des commissions selon la grille de l'annexe 1, (ii) des primes et récompenses des challenges publiés par la Société, en argent ou en nature, selon leur règlement en vigueur au moment de la vente comptée, et (iii) des sommes de parrainage prévues au contrat. Les récompenses en nature sont une rémunération de la prestation de l'Apporteur, pour la valeur indiquée dans le règlement. »",
  },
  {
    numero: 2,
    titre: "Récompenses en nature",
    texte:
      "La valeur d'une récompense en nature est le prix toutes taxes comprises payé par la Société pour l'acquérir. Elle figure sur l'autofacture du mois de sa remise, sur une ligne distincte, avec le régime de TVA de l'Apporteur ; lorsque l'Apporteur est redevable de la TVA, la taxe afférente à cette ligne lui est versée en argent avec le règlement du mois.",
  },
  {
    numero: 3,
    titre: "Caractère facultatif",
    texte:
      "Les challenges sont facultatifs. Ils ne créent aucune obligation de résultat, d'activité minimale ou d'exclusivité pour l'Apporteur.",
  },
  {
    numero: 4,
    titre: "Entrée en vigueur",
    texte:
      "Le présent avenant s'applique aux ventes comptées à compter de sa signature. Il ne modifie aucune autre stipulation du contrat.",
  },
];
