// Messages affichés quand une action des QR codes refuse une saisie ou un droit.
// Les actions renvoient vers la page d'origine avec `?erreur=<code>` : seuls les codes
// de cette liste sont reconnus, aucun texte libre ne passe par l'adresse.

export type CodeErreurQr = "droit" | "saisie" | "slug-pris" | "introuvable";

const MESSAGES: Record<CodeErreurQr, string> = {
  droit: "Vous n'avez pas le droit de modifier les QR codes. Rien n'a été enregistré.",
  saisie:
    "La saisie n'est pas valide. Vérifiez le libellé, l'adresse de destination (https://…) et le slug (minuscules, chiffres et tirets). Rien n'a été enregistré.",
  "slug-pris": "Ce slug est déjà utilisé par un autre QR. Choisissez-en un autre.",
  introuvable: "Ce QR est introuvable : il a peut-être déjà été supprimé.",
};

/** Message lisible pour un code reçu dans l'adresse ; `null` si absent ou inconnu. */
export function messageErreurQr(code: string | string[] | undefined): string | null {
  if (typeof code !== "string") return null;
  return Object.prototype.hasOwnProperty.call(MESSAGES, code)
    ? MESSAGES[code as CodeErreurQr]
    : null;
}
