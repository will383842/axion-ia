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

/**
 * Parmi `ids`, les dossiers d'essai RECONNUS (même critère que l'annonce d'un challenge). Une fiche
 * illisible n'est jugée que sur ses valeurs en clair (SIREN, note) : elle n'est pas écartée faute de
 * pouvoir la lire.
 */
export async function idsDossiersEssai(ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const dossiers = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, siren: true, nom: true, email: true, noteInterne: true },
  });
  const lu = (valeur: string): string | null => {
    try {
      return clair(valeur);
    } catch {
      return null;
    }
  };
  return new Set(
    dossiers
      .filter((d) =>
        estDossierEssaiParIdentite({
          siren: d.siren,
          nomClair: lu(d.nom),
          emailClair: lu(d.email),
          noteInterne: d.noteInterne,
        }),
      )
      .map((d) => d.id),
  );
}
