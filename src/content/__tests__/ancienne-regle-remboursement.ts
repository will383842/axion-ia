/**
 * L'ancienne règle de remboursement de la Journée IA (« 3 fois le prix », « 4 470 € »). Partagée par
 * `une-seule-regle-de-remboursement.spec.ts` et par le test du contrat proposé aux apporteurs.
 */
export const ANCIENNE_REGLE =
  /(?:3|trois) fois (?:le|son) prix|(?:n[’']atteign\w+|inférieur\w*)\s+(?:pas\s+)?(?:\d+|trois|cinq)\s+fois|4[   .]?470\s?(?:€|euros?|EUR)/;
