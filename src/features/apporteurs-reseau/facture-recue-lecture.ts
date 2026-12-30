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

export interface FactureRecueAffichee {
  numero: string;
  /** La date écrite sur la facture de la personne, pas celle de notre contrôle. */
  dateFacture: Date;
  echeanceLe: Date | null;
}

/**
 * Ce que le virement lit d'une facture reçue : échéance et numéro de la personne. Table absente ou illisible :
 * rien (le virement garde son affichage ordinaire). `strict` : une lecture en échec lève (relevé, écrit pour toujours).
 */
export async function lireEcheancesRecues(
  references: readonly string[],
  strict = false,
): Promise<Map<string, FactureRecueAffichee>> {
  const out = new Map<string, FactureRecueAffichee>();
  const voulues = [...new Set(references.filter((r) => r.startsWith(PREFIXE_FACTURE_RECUE)))];
  if (voulues.length === 0) return out;
  try {
    const l = await prisma.apporteurFactureRecue.findMany({
      where: { reference: { in: voulues } },
      select: { reference: true, numeroFournisseur: true, dateFacture: true, echeanceLe: true },
    });
    for (const f of l)
      out.set(f.reference!, {
        numero: f.numeroFournisseur,
        // Midi UTC : le même jour à Paris.
        dateFacture: new Date(f.dateFacture.getTime() + 12 * 3_600_000),
        echeanceLe: f.echeanceLe ? new Date(f.echeanceLe.getTime() + 12 * 3_600_000) : null,
      });
  } catch (err) {
    if (strict) throw err;
    // Table absente : aucun complément d'affichage.
  }
  return out;
}

/**
 * Les lignes de CET apporteur couvertes par une facture reçue et pas encore contrôlée : on ne la redemande pas.
 * Table absente ou illisible : rien (la page demande la facture, comme sans elle).
 */
export async function lireLignesAControler(apporteurId: string): Promise<Set<string>> {
  try {
    const l = await prisma.apporteurFactureRecue.findMany({
      where: { apporteurId, genre: "facture", statut: "a_controler" },
      select: { commissionIds: true },
    });
    return new Set(l.flatMap((f) => f.commissionIds));
  } catch {
    return new Set();
  }
}

/**
 * Les lignes de CET apporteur dont la DERNIÈRE facture envoyée a été refusée : le code du motif, jamais
 * le texte libre de l'équipe. Table absente ou illisible : rien.
 */
export async function lireFacturesRefusees(apporteurId: string): Promise<Map<string, string>> {
  try {
    const l = await prisma.apporteurFactureRecue.findMany({
      where: { apporteurId, genre: "facture" },
      orderBy: { saisieAt: "asc" },
      select: { commissionIds: true, statut: true, motifCode: true },
    });
    // La facture la plus récente de chaque ligne : la liste est lue dans l'ordre de saisie.
    const derniere = new Map(l.flatMap((f) => f.commissionIds.map((id) => [id, f] as const)));
    return new Map(
      [...derniere]
        .filter(([, f]) => f.statut === "refusee")
        .map(([id, f]) => [id, f.motifCode ?? "autre"]),
    );
  } catch {
    return new Map();
  }
}
