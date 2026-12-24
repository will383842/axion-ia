/**
 * Fiche V2-31B — l'adresse « Voir dans le CRM Pro » d'un apporteur. Lecture seule de
 * `crm_reseau_synchro`. Sans `CRM_RESEAU_LIEN_BASE_URL` valide : aucune requête, aucun lien.
 */

import { isUuid } from "@/lib/is-uuid";
import { prisma } from "@/lib/prisma";

/** `https://hôte[:port]`, barre finale admise. Contrôlé sur le texte BRUT : `URL` normalise. */
const ORIGINE_SEULE = /^https:\/\/[^/\\?#@\s]+\/?$/i;

/** `<origine>/reseau/lien/<uuid>`, ou `null`. Ne lève jamais. */
export function construireLienCrm(base: string | undefined, apporteurId: string): string | null {
  const brut = base?.trim() ?? "";
  if (!ORIGINE_SEULE.test(brut) || !isUuid(apporteurId)) return null;
  try {
    return `${new URL(brut).origin}/reseau/lien/${apporteurId}`;
  } catch {
    return null;
  }
}

/** L'adresse, seulement si l'apporteur est déjà arrivé au CRM. */
export async function lireLienCrm(apporteurId: string): Promise<string | null> {
  const lien = construireLienCrm(process.env.CRM_RESEAU_LIEN_BASE_URL, apporteurId);
  if (!lien) return null;
  try {
    const ligne = await prisma.crmReseauSynchro.findUnique({
      where: { apporteurId },
      select: { acquitteLe: true },
    });
    return ligne?.acquitteLe ? lien : null;
  } catch (err) {
    // Seul un code court sort au journal : un message Prisma peut citer l'hôte.
    const code = (err as { code?: unknown } | null)?.code;
    const court = typeof code === "string" && /^[A-Z0-9_]{1,16}$/.test(code) ? code : "inconnu";
    console.error("[crm-reseau] lien_non_disponible", court);
    return null;
  }
}
