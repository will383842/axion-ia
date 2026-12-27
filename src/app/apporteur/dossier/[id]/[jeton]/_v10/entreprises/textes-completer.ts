// « Compléter une entreprise » : tous les mots de l'écran de l'apporteur, et le rappel de la réponse.
import type { MonComplement } from "@/features/apporteurs-reseau/completer/complements";

/** Cookie court, borné à la page : la réponse et la saisie ne passent jamais par l'adresse. */
export const COOKIE_COMPLEMENT = "apporteur_complement";
export const COOKIE_COMPLEMENT_SECONDES = 60;

export interface RetourComplement {
  presentation: string;
  issue: "envoye" | "erreur";
  message: string;
  type: string;
  /** Vide après un envoi réussi, gardée après une erreur. */
  valeur: string;
}

/** Valeur du cookie relue ; tout ce qui n'a pas la forme attendue est ignoré. */
export function lireRetourComplement(brut: string | undefined): RetourComplement | null {
  if (!brut) return null;
  try {
    const r = JSON.parse(brut) as Partial<RetourComplement>;
    const textes = [r.presentation, r.message, r.type, r.valeur];
    if (textes.some((t) => typeof t !== "string")) return null;
    return r.issue === "envoye" || r.issue === "erreur" ? (r as RetourComplement) : null;
  } catch {
    return null;
  }
}

export const TEXTES_COMPLETER = {
  titre: "Compléter",
  aide: "Une information sur l'entreprise : standard, adresse, page de l'entreprise. N'écrivez aucun nom de personne.",
  vide: "Vous n'avez encore rien proposé pour cette entreprise.",
  propositions: "Vos propositions",
  type: "Information",
  valeur: "Ce que vous proposez",
  attente: "L'envoi prend quelques secondes : n'appuyez qu'une fois.",
  bouton: "Envoyer la proposition",
  envoye: "Merci. Votre proposition est enregistrée : notre équipe la vérifie avant tout ajout.",
  erreur: "L'envoi n'a pas abouti. Réessayez.",
  etats: {
    en_verification: "en cours de vérification",
    valide_non_transmis:
      "validé par notre équipe, pas encore transmis à notre fichier d'entreprises",
    transmis: "validé et transmis à notre fichier d'entreprises",
    non_retenu: "non retenu",
  } satisfies Record<MonComplement["etat"], string>,
} as const;
