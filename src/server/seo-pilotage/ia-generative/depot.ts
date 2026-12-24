/**
 * G7 · Décision d'un dépôt (testable sans Next ni session) : rôle, type déclaré, import. Rend le code
 * `resultat` affiché au retour sur l'écran. Une panne de stockage ne devient jamais « refusé ».
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { SourceIa } from "./lecture-csv";
import { importerIa } from "./stockage";

export type CodeDepotIa =
  | "ia_deposee"
  | "ia_deja_deposee"
  | "ia_interdit"
  | "ia_type_inconnu"
  | "ia_fichier_vide"
  | "ia_fichier_trop_gros"
  | "ia_pas_csv"
  | "ia_colonnes_google"
  | "ia_colonnes_bing"
  | "ia_aucune_ligne"
  | "ia_indisponible";

export async function deciderDepotIa(entree: {
  readonly role: string;
  readonly source: unknown;
  readonly texte: string;
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly maintenant: Date;
}): Promise<CodeDepotIa> {
  if (entree.role !== "super_admin" && entree.role !== "admin") return "ia_interdit";
  if (entree.source !== "google" && entree.source !== "bing") return "ia_type_inconnu";
  try {
    const r = await importerIa(
      entree.prisma,
      entree.source as SourceIa,
      entree.texte,
      entree.maintenant,
    );
    if (r.issue === "fait") return "ia_deposee";
    if (r.issue === "deja_importe") return "ia_deja_deposee";
    switch (r.raison) {
      case "vide":
        return "ia_fichier_vide";
      case "trop_gros":
        return "ia_fichier_trop_gros";
      case "pas_csv":
        return "ia_pas_csv";
      case "colonnes_manquantes":
        return entree.source === "google" ? "ia_colonnes_google" : "ia_colonnes_bing";
      default:
        return "ia_aucune_ligne";
    }
  } catch {
    return "ia_indisponible";
  }
}
