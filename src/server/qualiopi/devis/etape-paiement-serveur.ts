import { prisma } from "@/lib/prisma";
import {
  etapePaiementDevis,
  estFactureAcompte,
  type EtapePaiementDevis,
  type FacturePourPaiement,
} from "./etape-paiement";

/** Libellé d'une facture = désignation de sa première ligne (JSON `lignes`). */
export function libelleFacture(lignes: unknown): string {
  if (!Array.isArray(lignes)) return "";
  const l = lignes[0] as { designation?: unknown } | undefined;
  return typeof l?.designation === "string" ? l.designation : "";
}

export async function facturesPourPaiement(devisId: string): Promise<FacturePourPaiement[]> {
  const rows = await prisma.factureFormation.findMany({
    where: { devisId, avoirDeId: null },
    select: { lignes: true, statut: true },
  });
  return rows.map((r) => ({ libelle: libelleFacture(r.lignes), statut: String(r.statut) }));
}

export async function lireEtapePaiementDevis(devisId: string): Promise<EtapePaiementDevis> {
  return etapePaiementDevis({}, await facturesPourPaiement(devisId));
}

/**
 * Après un encaissement : si la facture est l'acompte SOLDÉ d'un devis, pose
 * `acompteRecu=true` sur la session / mission d'audit liée au devis (une seule
 * transaction). Sans effet pour toute autre facture. Idempotent.
 */
export async function propagerAcompteRecu(factureId: string): Promise<boolean> {
  const f = await prisma.factureFormation.findUnique({
    where: { id: factureId },
    select: { devisId: true, statut: true, lignes: true, paidAt: true, montantTtcCents: true },
  });
  if (!f || !f.devisId) return false;
  if (!estFactureAcompte({ libelle: libelleFacture(f.lignes), statut: String(f.statut) })) {
    return false;
  }
  if (f.statut !== "payee") return false;
  const devisId = f.devisId;
  const data = {
    acompteRecu: true,
    acompteDateVersement: f.paidAt ?? new Date(),
    acompteMoyen: "virement",
    ...(f.montantTtcCents != null ? { acompteMontantCents: f.montantTtcCents } : {}),
  };
  await prisma.$transaction([
    prisma.trainingSession.updateMany({ where: { devisId, acompteRecu: false }, data }),
    prisma.auditMission.updateMany({ where: { devisId, acompteRecu: false }, data }),
  ]);
  return true;
}
