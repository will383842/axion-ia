// ⚠️ AUCUN import : atteint sous Next ET sous le worker (tsx).
// Ce que la file d'e-mails répond quand l'envoi n'est pas « envoye » — en français, jamais le code.
// Texte seul : aucune règle d'envoi ni de contrat n'est touchée ici.

export type IssueEnvoiNonPartie = "en-validation" | "retenu" | "indisponible" | "fiche-retiree";

const LIBELLES: Record<IssueEnvoiNonPartie, string> = {
  "en-validation":
    "L'e-mail est en attente de validation dans la file des e-mails : il n'est pas encore parti.",
  retenu: "L'e-mail est gardé en attente dans la file des e-mails : il n'est pas encore parti.",
  indisponible:
    "La file des e-mails ne répond pas : l'e-mail n'est pas parti. Renvoyez-le dans un instant.",
  "fiche-retiree":
    "Cette fiche est retirée du réseau : l'e-mail n'est pas parti (il n'est pas lié à l'argent).",
};

/** Phrase pour un résultat d'envoi autre que « envoye » (valeur inconnue : repli prudent). */
export function libelleIssueEnvoi(code: string): string {
  return (
    LIBELLES[code as IssueEnvoiNonPartie] ??
    "L'e-mail n'est pas parti : vérifiez la file des e-mails."
  );
}
