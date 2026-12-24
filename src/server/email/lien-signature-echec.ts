/**
 * W1-S5 — un lien de signature porté par un e-mail JAMAIS PARTI ne reste pas utilisable.
 *
 * Deux usages, tous deux sur le trajet du worker d'e-mails (module neutre : ni `server-only`,
 * ni Next, seulement la base et `lien-precedent.ts`) :
 *   · à l'échec final « rien parti » (ou avant toute transmission) : le lien est retiré, et le précédent redevient vivant
 *     s'il y en avait un. Au PREMIER envoi il n'y a pas de précédent (`rendreLienPrecedent`
 *     ne fait alors rien) : le lien neuf est quand même retiré ;
 *   · au départ : un e-mail dont le lien est inconnu, révoqué ou périmé ne part pas.
 *
 * ⛔ Ni l'URL ni le jeton ne sortent d'ici : ni journal, ni erreur.
 */

import { prisma } from "@/lib/prisma";
import {
  MOTIF_LIEN_NON_PARTI,
  MOTIF_REMPLACE,
  jetonDuLienSignature,
  ligneDuLien,
  rendreLienPrecedent,
} from "@/server/qualiopi/documents/signature/lien-precedent";

export { MOTIF_LIEN_NON_PARTI };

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

type LigneLien = NonNullable<Awaited<ReturnType<typeof ligneDuLien>>>;

/**
 * Un lien déjà remplacé, dont l'e-mail n'est pas parti, change de motif : il n'est plus un
 * candidat à la restitution (`rendreLienPrecedent`). Le lien qu'IL avait remplacé prend sa
 * place (même instant de révocation que lui) : sinon, au retrait du lien suivant, rien ne
 * serait rendu (deux envois croisés).
 */
async function ecarterLeRemplace(ligne: LigneLien): Promise<void> {
  const remplaceAt = ligne.revokedAt;
  if (remplaceAt === null) return;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.documentSignatureToken.updateMany({
      where: { id: ligne.id, revokedMotif: MOTIF_REMPLACE, revokedById: null, usedAt: null },
      data: { revokedMotif: MOTIF_LIEN_NON_PARTI },
    });
    if (count !== 1) return;
    await tx.documentSignatureToken.updateMany({
      where: {
        documentGenereId: ligne.documentGenereId,
        partie: ligne.partie as never,
        id: { not: ligne.id },
        revokedMotif: MOTIF_REMPLACE,
        revokedById: null,
        revokedAt: ligne.createdAt,
      },
      data: { revokedAt: remplaceAt },
    });
  });
}

/** Même écriture pour un e-mail arrêté au départ. Lève si la base ne répond pas. */
export async function ecarterLiensRemplaces(payload: unknown): Promise<void> {
  for (const url of liensDeSignature(payload)) {
    const ligne = await ligneDuLien(url);
    if (ligne !== null && ligne.revokedAt !== null) await ecarterLeRemplace(ligne);
  }
}

/** Retire les liens d'un e-mail qui n'est pas parti. Lève si la base ne répond pas. */
export async function revoquerLiensNonPartis(payload: unknown): Promise<void> {
  for (const url of liensDeSignature(payload)) {
    const ligne = await ligneDuLien(url);
    if (ligne === null) continue;
    if (ligne.revokedAt !== null) {
      await ecarterLeRemplace(ligne);
      continue;
    }
    // Lien déjà ouvert : la personne l'a reçu, rien n'est touché.
    if (ligne.usedAt !== null) continue;
    // Un lien précédent existe : l'échange est défait (le neuf est retiré, l'ancien rendu).
    // S'il lève, le lien neuf est quand même retiré ci-dessous.
    if (await rendreLienPrecedent(url, "revoquer").catch(() => false)) continue;
    const { count } = await prisma.documentSignatureToken.updateMany({
      where: { id: ligne.id, revokedAt: null, usedAt: null },
      data: { revokedAt: new Date(), revokedMotif: MOTIF_LIEN_NON_PARTI },
    });
    // Remplacé entre la lecture et l'écriture : il ne doit pas rester candidat à la restitution.
    if (count === 0) {
      const relu = await ligneDuLien(url);
      if (relu !== null && relu.revokedAt !== null) await ecarterLeRemplace(relu);
    }
  }
}

/** Vrai si un lien du payload est inconnu, révoqué ou périmé. Lève si la base ne répond pas. */
export async function porteUnLienMort(
  payload: unknown,
  maintenant: Date = new Date(),
): Promise<boolean> {
  for (const url of liensDeSignature(payload)) {
    const ligne = await ligneDuLien(url);
    if (ligne === null || ligne.revokedAt !== null) return true;
    if (ligne.expiresAt.getTime() <= maintenant.getTime()) return true;
  }
  return false;
}
