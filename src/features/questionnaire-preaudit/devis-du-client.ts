import "server-only";

/**
 * Les devis d'un client, en LECTURE SEULE, pour le bloc « Devis de ce client » de la page d'envoi du
 * questionnaire (2026-12-18). Les liens réutilisent ceux de la fiche devis : l'aperçu PDF pour un
 * brouillon, le PDF émis sinon. Aucun envoi, aucune écriture.
 */
import { prisma } from "@/lib/prisma";
import { urlPdfDevisEmis } from "@/server/qualiopi/devis/console-chaine-devis";

export interface DevisPourApercu {
  readonly id: string;
  readonly numero: string;
  readonly statut: string;
  readonly montantHtCents: number;
  /** Lien vers le PDF (aperçu du brouillon ou PDF émis) ; null s'il n'en existe pas encore. */
  readonly pdfHref: string | null;
}

export async function listerDevisPourApercu(clientId: string): Promise<DevisPourApercu[]> {
  const lignes = await prisma.devis.findMany({
    where: { clientId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      numero: true,
      statut: true,
      montantTotalHtCents: true,
      documentGenereId: true,
    },
  });
  return lignes.map((d) => ({
    id: d.id,
    numero: d.numero,
    statut: d.statut,
    montantHtCents: d.montantTotalHtCents,
    pdfHref: d.statut === "brouillon" ? `/api/qualiopi/devis/${d.id}/apercu` : urlPdfDevisEmis(d),
  }));
}
