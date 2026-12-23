/**
 * Archive en base des résultats enrichis de l'inspection (P-mesure-3) : chemin × jour × type.
 * Aucune URL de Google ni requête : des types, des compteurs et les messages bornés de Google.
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_ENRICHIS_ARCHIVE_ENABLED="true"` exact, rien n'est écrit.
 * Le dernier passage d'un jour remplace les lignes du couple chemin + jour. Table absente : saut.
 * Aucune purge ici (politique de conservation : P-mesure-7).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { estTableAbsente } from "../interrupteur";
import type { DetailEnrichi } from "./enrichis";

export type PrismaEnrichis = Partial<Pick<PrismaClient, "gscInspectionEnrichi">>;

export function archiveEnrichisActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_ENRICHIS_ARCHIVE_ENABLED"] === "true";
}

const jourUtc = (d: Date): Date => new Date(`${d.toISOString().slice(0, 10)}T00:00:00Z`);

/** Rend le nombre de lignes écrites ; 0 si la table est absente. */
export async function archiverEnrichis(
  prisma: PrismaEnrichis,
  chemin: string,
  quand: Date,
  detail: DetailEnrichi,
  dernierPassageRobot: Date | null,
): Promise<number> {
  const table = prisma.gscInspectionEnrichi;
  if (!table) return 0;
  const jour = jourUtc(quand);
  try {
    await table.deleteMany({
      where: { chemin, jour, type: { notIn: detail.lignes.map((l) => l.type) } },
    });
    for (const l of detail.lignes) {
      const valeurs = {
        elements: l.elements,
        valides: l.valides,
        erreurs: l.erreurs,
        avertissements: l.avertissements,
        verdict: detail.verdict,
        problemes: l.problemes.map((p) => ({ ...p })),
        dernierPassageRobot,
      };
      await table.upsert({
        where: { chemin_jour_type: { chemin, jour, type: l.type } },
        create: { chemin, jour, type: l.type, ...valeurs },
        update: valeurs,
      });
    }
  } catch (err) {
    if (!estTableAbsente(err)) throw err;
    console.warn("[inspection] table des résultats enrichis absente : rien d'archivé");
    return 0;
  }
  return detail.lignes.length;
}

/** Dépendance de la rotation : absente quand l'interrupteur est éteint. */
export function depArchiveEnrichis(
  prisma: PrismaEnrichis,
  maintenant: () => Date,
  env: Readonly<Record<string, string | undefined>> = process.env,
): {
  archiverEnrichis?: (
    chemin: string,
    detail: DetailEnrichi,
    dernierPassageRobot: Date | null,
  ) => Promise<number>;
} {
  if (!archiveEnrichisActive(env)) return {};
  return {
    archiverEnrichis: (chemin, detail, passage) =>
      archiverEnrichis(prisma, chemin, maintenant(), detail, passage),
  };
}
