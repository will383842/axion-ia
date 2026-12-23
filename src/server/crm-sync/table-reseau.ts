/**
 * Fiche CRM3 — la table `crm_reseau_synchro` (suivi des apporteurs) existe-t-elle
 * VRAIMENT en base, avec toutes les colonnes de sa migration ?
 *
 * Un déploiement vert ne prouve pas que le schéma a bougé (`AGENTS.md`). Seul le
 * catalogue est lu (`information_schema.columns`), aucune ligne de la table.
 * Aucun cache : la réponse est celle de l'instant. Un doute (base stub, erreur)
 * rend `non_verifiable`, jamais `absente`.
 */

import { prisma } from "@/lib/prisma";

export type EtatTableReseau = "presente" | "absente" | "incomplete" | "non_verifiable";

/** Les colonnes de la migration `20261223120000_crm_reseau_synchro`. */
export const COLONNES_TABLE_RESEAU = [
  "apporteur_id",
  "version",
  "empreinte",
  "empreinte_indicateurs",
  "emis_le",
  "crm_vu_le",
  "crm_empreinte",
  "acquitte_le",
  "empreinte_refusee",
  "refuse_le",
  "dernier_code",
  "dernier_essai_le",
  "created_at",
  "updated_at",
] as const;

/** Seul un code court sort au journal : un message Prisma peut citer l'hôte. */
function codeErreur(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[A-Z0-9_]{1,16}$/.test(code) ? code : "inconnu";
}

export async function lireEtatTableReseau(): Promise<EtatTableReseau> {
  // Le proxy stub répondrait `[]`, qui se lirait « absente ».
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return "non_verifiable";
  try {
    const lignes = await prisma.$queryRaw<{ colonne: string }[]>`
      SELECT column_name::text AS colonne
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'crm_reseau_synchro'`;
    if (lignes.length === 0) return "absente";
    const presentes = new Set(lignes.map((ligne) => ligne.colonne));
    return COLONNES_TABLE_RESEAU.every((c) => presentes.has(c)) ? "presente" : "incomplete";
  } catch (err) {
    console.error("[crm-reseau] table_non_verifiable", codeErreur(err));
    return "non_verifiable";
  }
}
