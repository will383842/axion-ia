/**
 * Lot 0-F : les écarts d'argent CONNUS entre ce que les écrans devraient montrer et ce qu'ils montrent.
 *
 * La comparaison est exacte : un écart nouveau fait rougir, et un écart corrigé aussi, tant que sa
 * ligne n'est pas retirée par le lot qui le corrige. On n'ajoute jamais une ligne pour faire taire un
 * test sans une référence et un lot.
 */
export interface EcartAttendu {
  /** Cas de `CAS_ARGENT`. */
  cas: string;
  ecran: "ancien" | "nouveau" | "console";
  critere: string;
  /** Numéro du constat (partie D du plan). */
  ref: string;
  /** Lot qui le corrige et retire la ligne. */
  lot: string;
  depuis: string;
  quoi: string;
}

const e = (
  cas: string,
  ecran: EcartAttendu["ecran"],
  critere: string,
  ref: string,
  lot: string,
  quoi: string,
): EcartAttendu => ({ cas, ecran, critere, ref, lot, depuis: "2026-12-26", quoi });

export const ECARTS_ARGENT_ATTENDUS: readonly EcartAttendu[] = [
  e(
    "reprise_apres_versement",
    "nouveau",
    "montant-facture",
    "A-01",
    "3-A",
    "Après le virement, la facture montre son total sans l'avoir.",
  ),
  e(
    "facture_en_partie_contestee",
    "nouveau",
    "montant-facture",
    "A-01",
    "3-A",
    "La part contestée manque au montant de la facture.",
  ),
  e(
    "resilie",
    "nouveau",
    "pieces",
    "A-02",
    "3-B",
    "Un résilié ne retrouve ni son avoir ni son relevé.",
  ),
  e("annulee", "nouveau", "rien-sous-a-venir", "A-03", "3-C", "Annulée rangée sous « À venir »."),
  e("retenue", "nouveau", "rien-sous-a-venir", "A-03", "3-C", "Retenue rangée sous « À venir »."),
  e(
    "sans_commission",
    "nouveau",
    "rien-sous-a-venir",
    "A-03",
    "3-C",
    "Sans commission rangée sous « À venir ».",
  ),
  e(
    "litige",
    "nouveau",
    "aucun-delai-promis",
    "A-04",
    "3-D",
    "« Pourquoi ce montant ? » annonce un délai sur une ligne contestée.",
  ),
  e(
    "examen",
    "nouveau",
    "aucun-delai-promis",
    "A-04",
    "3-D",
    "« Pourquoi ce montant ? » annonce une échéance sur une ligne en examen.",
  ),
  e(
    "prime",
    "nouveau",
    "prime-dite-prime",
    "A-05",
    "3-D",
    "Une prime est expliquée comme un parrainage prévu au contrat.",
  ),
  e(
    "prime_challenges_eteints",
    "nouveau",
    "lignes",
    "A-06",
    "3-E",
    "Challenges éteints : le virement s'affiche, la ligne de la prime est cachée.",
  ),
  e(
    "avoir",
    "nouveau",
    "regle-remboursement",
    "A-07",
    "3-E",
    "La règle des commissions en cas de remboursement n'est pas écrite.",
  ),
  e(
    "liste_coupee",
    "nouveau",
    "liste-coupee-annoncee",
    "A-08",
    "3-E",
    "La liste coupée n'est pas annoncée.",
  ),
  e(
    "reprise_apres_versement",
    "ancien",
    "verse",
    "A-10",
    "3-F1",
    "« Versé » ne déduit pas la reprise.",
  ),
  e(
    "reprise_apres_versement",
    "nouveau",
    "verse",
    "A-10",
    "3-F1",
    "« Versé » ne déduit pas la reprise.",
  ),
  e(
    "reprise_apres_versement",
    "console",
    "verse",
    "A-10",
    "6-G",
    "« Versé (HT) » de la fiche ne déduit pas la reprise.",
  ),
  e(
    "liste_coupee",
    "nouveau",
    "accueil-ne-dit-pas-aucun",
    "X-06",
    "2-C",
    "L'accueil dit qu'aucun virement n'est prévu alors que la liste est coupée.",
  ),
];
