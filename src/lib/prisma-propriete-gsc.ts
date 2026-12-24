/**
 * P-gsc-12 B3 : les tables `gsc_*` portent une colonne `propriete` (vide = le site). Tant qu'un
 * appelant ne demande pas une propriété, lecture, mise à jour et suppression se limitent au site :
 * une 2e propriété ne peut pas entrer dans ses chiffres, y compris dans une requête écrite demain.
 * Le SQL brut échappe à ce filtre : il porte `propriete = ''` à la main (test dédié).
 */
import type { PrismaClient } from "../../prisma/generated/client";

export const PROPRIETE_DU_SITE = "";

export const MODELES_GSC = [
  "GscImportRun",
  "GscPageJour",
  "GscApparenceJour",
  "GscInspectionEnrichi",
  "GscRequete",
  "GscPageRequeteJour",
  "GscPageRequeteSemaine",
  "GscInspection",
] as const;

/** `create` et `createMany` n'ont pas de `where` : la base y pose la valeur du site. */
const CREATIONS = new Set(["create", "createMany", "createManyAndReturn"]);

export function bornerAuSite(operation: string, args: unknown): unknown {
  if (CREATIONS.has(operation)) return args;
  const a = (args ?? {}) as { where?: Record<string, unknown> };
  if (a.where?.["propriete"] !== undefined) return args;
  return { ...a, where: { ...a.where, propriete: PROPRIETE_DU_SITE } };
}

export function avecFiltrePropriete(client: PrismaClient): PrismaClient {
  const filtre = {
    $allOperations: ({
      operation,
      args,
      query,
    }: {
      operation: string;
      args: unknown;
      query: (a: never) => Promise<unknown>;
    }) => query(bornerAuSite(operation, args) as never),
  };
  return client.$extends({
    query: {
      gscImportRun: filtre,
      gscPageJour: filtre,
      gscApparenceJour: filtre,
      gscInspectionEnrichi: filtre,
      gscRequete: filtre,
      gscPageRequeteJour: filtre,
      gscPageRequeteSemaine: filtre,
      gscInspection: filtre,
    },
  }) as unknown as PrismaClient;
}
