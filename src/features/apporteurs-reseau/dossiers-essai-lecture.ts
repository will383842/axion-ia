// ⚠️ Atteint par le WORKER (passage quotidien, tsx hors Next) : aucun `server-only` ici.

import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { estDossierEssaiParIdentite } from "./dossier-essai";

/** Valeur en clair, ou exception si elle ne se déchiffre pas (clé absente comprise). */
function clair(valeur: string): string {
  const lu = decryptPii(valeur);
  if (lu === PII_DECRYPT_PLACEHOLDER) throw new Error("illisible");
  return lu;
}

/**
 * Parmi `ids`, les apporteurs LISIBLES qui ne sont pas des dossiers d'essai. Les illisibles sont
 * ajoutés à `illisibles`, s'il est fourni.
 */
export async function idsApporteursHorsEssai(
  ids: readonly string[],
  illisibles?: Set<string>,
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const dossiers = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, siren: true, nom: true, email: true, noteInterne: true },
  });
  const admis = new Set<string>();
  for (const d of dossiers) {
    try {
      const essai = estDossierEssaiParIdentite({
        siren: d.siren,
        nomClair: clair(d.nom),
        emailClair: clair(d.email),
        noteInterne: d.noteInterne,
      });
      if (!essai) admis.add(d.id);
    } catch {
      // Illisible : on ne sait pas qui c'est, rien ne part.
      illisibles?.add(d.id);
    }
  }
  return admis;
}
