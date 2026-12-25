/**
 * Exclusions de la page générique lues en base, PARTAGÉES par tous les lecteurs (page, points de carte, liste et
 * compteurs du département, masquage quotidien, création et filet) : un refus actif de la personne et un dossier
 * d'essai. Une seule lecture, une seule règle : la décision elle-même est `etatPublic` (page-provisoire-regles).
 *
 * Sans `server-only` : le worker (filet, masquage) l'importe. Table de refus pas encore migrée : aucun refus.
 */
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { estDossierEssaiParIdentite } from "./dossier-essai";

const tableAbsente = (e: unknown): boolean =>
  !!e && typeof e === "object" && (e as { code?: unknown }).code === "P2021";

function clair(brut: string | null): string | null {
  if (!brut) return null;
  try {
    return decryptPii(brut) ?? null;
  } catch {
    return null;
  }
}

export interface ExclusionsDePage {
  /** Dossiers dont la personne refuse la page (refus actif, non annulé). */
  refus: Set<string>;
  /** Dossiers d'essai (reconnus par leur identité, jamais montrés sur la carte ni en page). */
  essai: Set<string>;
}

/** Refus actifs et dossiers d'essai parmi ces dossiers : deux lectures quel que soit leur nombre. */
export async function exclusionsDePage(ids: readonly string[]): Promise<ExclusionsDePage> {
  const sortie: ExclusionsDePage = { refus: new Set(), essai: new Set() };
  if (ids.length === 0) return sortie;
  try {
    const l = await prisma.teamPageRefus.findMany({
      where: { apporteurId: { in: [...ids] }, annuleAt: null },
      select: { apporteurId: true },
    });
    for (const r of l) sortie.refus.add(r.apporteurId);
  } catch (e) {
    if (!tableAbsente(e)) throw e;
  }
  const dossiers = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, siren: true, nom: true, email: true, noteInterne: true },
  });
  for (const d of dossiers) {
    if (
      estDossierEssaiParIdentite({
        siren: d.siren ?? null,
        nomClair: clair(d.nom),
        emailClair: clair(d.email),
        noteInterne: d.noteInterne ?? null,
      })
    )
      sortie.essai.add(d.id);
  }
  return sortie;
}
