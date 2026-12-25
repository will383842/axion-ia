/**
 * Archive en base des résultats enrichis de l'inspection (P-mesure-3) : chemin × jour × type.
 * Aucune URL de Google ni requête : des types, des compteurs et les messages bornés de Google.
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_ENRICHIS_ARCHIVE_ENABLED="true"` exact, rien n'est écrit.
 * Le dernier passage d'un jour l'emporte pour le couple chemin + jour (types disparus remis à 0),
 * en UNE transaction.
 * Une panne (table absente comprise) remonte à l'appelant, qui la compte et n'avertit qu'une fois
 * par passage : l'inspection, elle, continue.
 * Aucune purge ici (politique de conservation : P-mesure-7).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import type { DetailEnrichi } from "./enrichis";

export type PrismaEnrichis = Partial<Pick<PrismaClient, "gscInspectionEnrichi" | "$transaction">>;

export function archiveEnrichisActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_ENRICHIS_ARCHIVE_ENABLED"] === "true";
}

const jourUtc = (d: Date): Date => new Date(`${d.toISOString().slice(0, 10)}T00:00:00Z`);

/** Rend le nombre de lignes écrites ; 0 sans accès à la table. Lève en cas de panne. */
export async function archiverEnrichis(
  prisma: PrismaEnrichis,
  chemin: string,
  quand: Date,
  detail: DetailEnrichi,
  dernierPassageRobot: Date | null,
): Promise<number> {
  const table = prisma.gscInspectionEnrichi;
  if (!table || !prisma.$transaction) return 0;
  const jour = jourUtc(quand);
  await prisma.$transaction([
    // Un type absent du dernier passage est NEUTRALISÉ (ligne gardée à 0), jamais supprimé.
    table.updateMany({
      where: { chemin, jour, type: { notIn: detail.lignes.map((l) => l.type) } },
      data: { elements: 0, valides: 0, erreurs: 0, avertissements: 0, problemes: [] },
    }),
    ...detail.lignes.map((l) => {
      const valeurs = {
        elements: l.elements,
        valides: l.valides,
        erreurs: l.erreurs,
        avertissements: l.avertissements,
        verdict: detail.verdict,
        problemes: l.problemes.map((p) => ({ ...p })),
        dernierPassageRobot,
      };
      return table.upsert({
        where: { chemin_jour_type: { chemin, jour, type: l.type } },
        create: { chemin, jour, type: l.type, ...valeurs },
        update: valeurs,
      });
    }),
  ]);
  return detail.lignes.length;
}

/** Un seul avertissement par passage : le nombre d'échecs est au bilan. Aucun chemin journalisé. */
export function avertirEchecArchive(err: unknown): void {
  const code = (err as { code?: unknown } | null)?.code;
  const nature = typeof code === "string" ? code : err instanceof Error ? err.name : "erreur";
  console.warn(`[inspection] résultats enrichis non archivés (${nature})`);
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
