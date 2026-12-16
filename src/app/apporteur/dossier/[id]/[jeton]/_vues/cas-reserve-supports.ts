// Pourquoi l'écran « Réservé » des supports s'affiche : UN cas, nommé, pour que le message dise la vraie raison.
// Ne décide d'aucun droit : l'accès reste exactement celui d'avant (page éteinte, lien d'exemple, lien inconnu,
// mode restreint, contrat non signé). Les textes sont dans `textes-supports.ts`.

import { etatDeLaPage, type StatutDossier } from "@/features/apporteurs-reseau/signature-regles";

export type CasReserveSupports = "eteinte" | "exemple" | "lien" | "restreint" | "non-signe";

export function casReserveSupports(e: {
  /** Faux si la page (ou l'une des fonctions dont elle dépend) est éteinte. */
  active: boolean;
  /** Vrai pour le lien d'exemple du site. */
  exemple: boolean;
  dossier: { statut: StatutDossier; restreint?: boolean | undefined } | null;
}): CasReserveSupports | null {
  if (!e.active) return "eteinte";
  if (e.exemple) return "exemple";
  if (!e.dossier) return "lien";
  if (e.dossier.restreint) return "restreint";
  const etat = etatDeLaPage(e.dossier.statut);
  // Refusé ou résilié : même écran neutre qu'un lien faux, jamais « contrat non signé » (règle de signature-regles.ts).
  if (etat === "neutre") return "lien";
  return etat === "signe" ? null : "non-signe";
}
