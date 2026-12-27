/** Espace client : ce qu'une adresse appelle comme prudence, sans rien refuser (ADR 0086, lot L5). PUR. */
import { natureAdresse } from "@/lib/email/nature-adresse";

import { estBoitePartagee } from "./regles";

export type AvertissementAdresse = "boite_partagee" | "messagerie_personnelle";

export function avertissementAdresse(email: string): AvertissementAdresse | null {
  if (estBoitePartagee(email)) return "boite_partagee";
  return natureAdresse(email) === "perso" ? "messagerie_personnelle" : null;
}
