// ⚠️ Atteint par le WORKER (retrait de page, purge RGPD) : aucun `server-only`, aucun `next/*`, et rien de ce que
// ce fichier importe n'en porte. Le dossier privé est calculé comme `racinePrivee()` de
// `src/server/equipe/photo-collaborateur.ts` (copié : ce module est `server-only`).
/**
 * B2 (audit ZA du 09/12/2026) — vider le brouillon « Ma page » d'une personne.
 *
 * Le brouillon tient à l'APPORTEUR (`team_page_brouillons.apporteur_id`), pas à la fiche : il survit au retrait de
 * la page, à l'effacement et à la purge si on ne le vide pas expressément. Ce n'est PAS une purge de personne :
 * la ligne est vidée par `update` (jamais supprimée) et seul le FICHIER privé de la photo du brouillon est retiré.
 * Aucune autre donnée n'est touchée.
 */
import { unlink } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";
import { prisma } from "@/lib/prisma";
import { getCvStorageBasePath } from "@/server/careers/cv-storage";

export const CHEMIN_PHOTO_BROUILLON = /^brouillons\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

/** Même racine que `racinePrivee()` de `photo-collaborateur.ts`. */
export function racinePriveeBrouillon(): string {
  return resolve(
    process.env["TEAM_PHOTO_PRIVATE_PATH"] ?? join(getCvStorageBasePath(), "equipe-photos"),
  );
}

/** Chemin absolu d'un fichier de brouillon, ou `null` s'il sort du dossier des brouillons. */
export function cheminAbsoluBrouillon(relatif: string): string | null {
  if (!CHEMIN_PHOTO_BROUILLON.test(relatif)) return null;
  const racine = racinePriveeBrouillon();
  const complet = resolve(racine, relatif);
  return complet.startsWith(racine + sep) ? complet : null;
}

const journaliser = (evenement: string, e: unknown): void => {
  console.error(evenement, (e as { code?: string } | null)?.code ?? "");
};

export async function retirerFichierBrouillon(relatif: string | null): Promise<void> {
  if (!relatif) return;
  const chemin = cheminAbsoluBrouillon(relatif);
  if (!chemin) return;
  try {
    await unlink(chemin);
  } catch (e) {
    if ((e as { code?: string }).code !== "ENOENT") journaliser("[ma-page-brouillon] fichier", e);
  }
}

/**
 * Vide le brouillon par `update` (jamais de suppression de ligne) et retire le fichier de la photo du disque.
 * Un échec de retrait est journalisé sans chemin.
 */
export async function viderBrouillon(apporteurId: string): Promise<void> {
  let ancien: string | null = null;
  try {
    const avant = await prisma.teamPageBrouillon.findUnique({
      where: { apporteurId },
      select: { photoChemin: true },
    });
    ancien = avant?.photoChemin ?? null;
  } catch (e) {
    if (estTableAbsente(e)) return;
    throw e;
  }
  await prisma.teamPageBrouillon.updateMany({
    where: { apporteurId },
    data: { reponses: {}, photoChemin: null, photoAvertissement: null },
  });
  await retirerFichierBrouillon(ancien);
}
