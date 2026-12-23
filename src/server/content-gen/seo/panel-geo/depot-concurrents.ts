/**
 * G8 · Décision d'un enregistrement de la liste de concurrents (testable sans Next ni session) :
 * rôle, validation, écriture. Rend le code `resultat` affiché au retour. Panne ≠ refus.
 */
import type { PrismaClient } from "../../../../../prisma/generated/client";
import { enregistrerConcurrents } from "./stockage-concurrents";

export type CodeConcurrents =
  "geo_enregistre" | "geo_desactive" | "geo_interdit" | "geo_refuse" | "geo_indisponible";

export async function deciderEnregistrementConcurrents(entree: {
  readonly role: string;
  readonly liste: unknown;
  readonly actif: boolean;
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
}): Promise<CodeConcurrents> {
  if (entree.role !== "super_admin" && entree.role !== "admin") return "geo_interdit";
  if (typeof entree.liste !== "string") return "geo_refuse";
  try {
    const r = await enregistrerConcurrents(entree.prisma, entree.liste, entree.actif);
    if (r.issue === "refuse") return "geo_refuse";
    return r.actif ? "geo_enregistre" : "geo_desactive";
  } catch {
    return "geo_indisponible";
  }
}
