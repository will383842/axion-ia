// État rendu par les actions des deux formulaires d'avis à jeton quand l'envoi est refusé :
// le message à montrer et ce que la personne avait saisi (rien n'est écrit dans l'adresse).

/** Refus qui laissent la personne sur le formulaire ; les autres (lien utilisé, retiré, expiré…) changent la page. */
const REFUS_CORRIGIBLES = [
  "champs",
  "consentement",
  "photo",
  "trop-de-tentatives",
  "erreur",
  "indisponible",
] as const;

export type RefusCorrigible = (typeof REFUS_CORRIGIBLES)[number];

export type SaisieAvis = Readonly<Record<string, string>>;

export type EtatFormulaireAvis = { message: string; saisie: SaisieAvis } | null;

export type ActionFormulaireAvis = (
  etat: EtatFormulaireAvis,
  formData: FormData,
) => Promise<EtatFormulaireAvis>;

export const estCorrigible = (code: string): code is RefusCorrigible =>
  (REFUS_CORRIGIBLES as readonly string[]).includes(code);

/** Champs de service, jamais renvoyés : le jeton est déjà dans la page, le leurre ne l'est pas pour une personne. */
const HORS_SAISIE = new Set(["invitationId", "jeton", "locale", "website", "ax_reserve"]);

/** Les textes saisis. La photo n'est pas renvoyée ; avec JavaScript, elle reste choisie dans la page. */
export function saisieDe(formData: FormData): SaisieAvis {
  const saisie: Record<string, string> = {};
  for (const [nom, valeur] of formData.entries()) {
    if (typeof valeur !== "string" || nom.startsWith("$") || HORS_SAISIE.has(nom)) continue;
    saisie[nom] = valeur;
  }
  return saisie;
}

/** Le refus à montrer dans le formulaire. */
export function etatDeRefus(
  code: RefusCorrigible,
  message: string,
  formData: FormData,
): NonNullable<EtatFormulaireAvis> {
  return {
    message:
      code === "indisponible"
        ? "Votre avis n'a pas pu être envoyé. Réessayez dans quelques minutes."
        : message,
    saisie: saisieDe(formData),
  };
}
