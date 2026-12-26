/**
 * Factures reçues : ce que la facturation et la reprise d'une prime en lisent ou écrivent. Module LÉGER
 * (base seule) : importé par `facturation.ts` et les gestes de la console, atteint par le WORKER.
 */
import { prisma } from "@/lib/prisma";

import type { Prisma } from "../../../prisma/generated/client";

import { MOTIF_FACTURE_APPORTEUR } from "./contrat-primes-reglement";
import { PREFIXE_FACTURE_RECUE } from "./facture-recue-regles";

type Tx = Prisma.TransactionClient;

/**
 * La prime change AVANT le virement : la facture acceptée est retirée et ses lignes reviennent en attente.
 * Aucun avoir n'est émis par nous. À appeler DANS la transaction du geste qui reprend la prime.
 */
export async function retirerFactureRecue(
  tx: Tx,
  reference: string,
  adminId: string,
  maintenant: Date,
): Promise<boolean> {
  const facture = await tx.apporteurFactureRecue.findUnique({ where: { reference } });
  if (!facture || facture.statut !== "conforme") return false;
  const versees = await tx.commissionApporteur.count({
    where: { autofactureNumero: reference, statut: { not: "due" } },
  });
  if (versees > 0) return false;
  await tx.commissionApporteur.updateMany({
    where: { autofactureNumero: reference, statut: "due" },
    data: {
      autofactureNumero: null,
      autofactureEmiseAt: null,
      autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
      autofactureAttenteDepuis: maintenant,
    },
  });
  const r = await tx.apporteurFactureRecue.updateMany({
    where: { id: facture.id, statut: "conforme" },
    // Le retrait s'écrit à part : qui a accepté la facture, et quand, reste lisible.
    data: { statut: "retiree", motifCode: "montant", retireePar: adminId, retireeAt: maintenant },
  });
  return r.count === 1;
}

/**
 * Ce que le virement lit d'une facture reçue : échéance et numéro de la personne. Table absente ou illisible :
 * rien (le virement garde son affichage ordinaire).
 */
export async function lireEcheancesRecues(
  references: readonly string[],
): Promise<Map<string, { numero: string; echeanceLe: Date | null }>> {
  const out = new Map<string, { numero: string; echeanceLe: Date | null }>();
  const voulues = [...new Set(references.filter((r) => r.startsWith(PREFIXE_FACTURE_RECUE)))];
  if (voulues.length === 0) return out;
  try {
    const l = await prisma.apporteurFactureRecue.findMany({
      where: { reference: { in: voulues } },
      select: { reference: true, numeroFournisseur: true, echeanceLe: true },
    });
    for (const f of l)
      out.set(f.reference!, {
        numero: f.numeroFournisseur,
        // Midi UTC : le même jour à Paris.
        echeanceLe: f.echeanceLe ? new Date(f.echeanceLe.getTime() + 12 * 3_600_000) : null,
      });
  } catch {
    // Table absente : aucun complément d'affichage.
  }
  return out;
}
