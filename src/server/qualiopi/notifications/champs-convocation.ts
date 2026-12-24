/**
 * Champs communs à la convocation du stagiaire et à la copie de l'entreprise.
 * Feuille volontairement légère : les deux chemins doivent écrire la même chose.
 */

import { formatLieu } from "@/server/qualiopi/lieu/format-lieu";
import type { PieceAJoindre } from "@/server/qualiopi/convocation-v2/pieces";

/** Formate une Date en "DD/MM/YYYY" (affichage email). */
export function fmtDate(d: Date | null | undefined): string {
  if (!d) return "—";
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/**
 * Le lieu, en clé FACULTATIVE : omise quand il est inconnu. L'ancienne valeur de
 * repli « Voir convocation » est retirée : dans une convocation, elle renvoyait
 * à elle-même.
 */
export function lieuSiConnu(session: Parameters<typeof formatLieu>[0]): { lieu?: string } {
  const lieu = formatLieu(session);
  return lieu ? { lieu } : {};
}

export function libellePiece(type: PieceAJoindre["type"]): string {
  switch (type) {
    case "convocation":
      return "convocation";
    case "programme":
      return "programme de formation";
    case "reglement_interieur":
      return "règlement intérieur";
    case "livret_accueil":
      return "livret d'accueil";
  }
}
