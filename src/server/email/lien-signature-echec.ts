/**
 * W1-S5 — un lien de signature porté par un e-mail JAMAIS PARTI ne reste pas utilisable.
 *
 * Deux usages, tous deux sur le trajet du worker d'e-mails (module neutre : ni `server-only`,
 * ni Next, seulement la base et `lien-precedent.ts`) :
 *   · à l'échec final « rien parti » : le lien est retiré, et le précédent redevient vivant
 *     s'il y en avait un. Au PREMIER envoi il n'y a pas de précédent (`rendreLienPrecedent`
 *     ne fait alors rien) : le lien neuf est quand même retiré ;
 *   · au départ : un e-mail dont le lien est déjà retiré ne part pas.
 *
 * ⛔ Ni l'URL ni le jeton ne sortent d'ici : ni journal, ni erreur.
 */

import { prisma } from "@/lib/prisma";
import {
  jetonDuLienSignature,
  ligneDuLien,
  rendreLienPrecedent,
} from "@/server/qualiopi/documents/signature/lien-precedent";

export const MOTIF_LIEN_NON_PARTI = "E-mail non parti : lien de signature retiré";

export const MOTIF_LIEN_RETIRE_AU_DEPART =
  "Lien de signature retiré : renvoyez depuis la fiche du document.";

/** Les liens de signature du payload (clés `signatureUrl` et `lien`). */
export function liensDeSignature(payload: unknown): string[] {
  if (payload === null || typeof payload !== "object") return [];
  const p = payload as Record<string, unknown>;
  return [p["signatureUrl"], p["lien"]].filter(
    (v): v is string => jetonDuLienSignature(v) !== null,
  );
}

/** Retire les liens d'un e-mail qui n'est pas parti. Lève si la base ne répond pas. */
export async function revoquerLiensNonPartis(payload: unknown): Promise<void> {
  for (const url of liensDeSignature(payload)) {
    // Un lien précédent existe : l'échange est défait (le neuf est retiré, l'ancien rendu).
    if (await rendreLienPrecedent(url, "revoquer")) continue;
    const ligne = await ligneDuLien(url);
    if (ligne === null || ligne.revokedAt !== null) continue;
    await prisma.documentSignatureToken.updateMany({
      where: { id: ligne.id, revokedAt: null, usedAt: null },
      data: { revokedAt: new Date(), revokedMotif: MOTIF_LIEN_NON_PARTI },
    });
  }
}

/** Vrai si un lien du payload est révoqué. Lève si la base ne répond pas. */
export async function porteUnLienRetire(payload: unknown): Promise<boolean> {
  for (const url of liensDeSignature(payload)) {
    if ((await ligneDuLien(url))?.revokedAt) return true;
  }
  return false;
}
