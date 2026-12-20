// Message de retour d'une action de la page « À relire » (module PUR, partagé page ↔ actions).

export const COOKIE_MESSAGE = "cc-relire-message";

export const MESSAGE_ROLE_LECTURE = "Votre rôle permet de lire cette page, pas d'y décider.";

export const MESSAGE_ECHEC = "L'action a échoué. Rechargez la page, puis réessayez.";

/** Bornes de la consigne de « Demander des modifications » (10 : `requestEdits` ; 5 000 : son schéma). */
export const CONSIGNE_MIN = 10;
export const CONSIGNE_MAX = 5000;

export interface MessageRelire {
  readonly ok: boolean;
  readonly message: string;
}

/** Lit le cookie ; `null` si absent ou de forme inattendue. */
export function lireMessage(brut: string | undefined): MessageRelire | null {
  if (!brut) return null;
  try {
    const v = JSON.parse(brut) as Record<string, unknown>;
    if (typeof v.ok === "boolean" && typeof v.message === "string" && v.message !== "") {
      return { ok: v.ok, message: v.message.slice(0, 600) };
    }
  } catch {
    // cookie illisible : on l'ignore
  }
  return null;
}
