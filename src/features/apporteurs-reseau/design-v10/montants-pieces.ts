// Montants HT des cartes de « Factures et relevés » (lot 3-A), LECTURE SEULE, côté serveur.
//
// Chaque montant vient des totaux FIGÉS de la pièce (`PieceAutofactureApporteur`, écrits à
// l'émission), jamais d'une ligne de commission ni d'un virement à venir : il ne change donc pas
// quand la facture est payée. Les avoirs déduits d'une facture sont ceux que les lignes de CET
// apporteur rattachent à elle (`autofactureNumero` + `avoirNumero`, écrits à l'émission).
// Un total qui manque (pièce ancienne, table absente) : aucun montant, jamais un montant partiel.

import "server-only";

import { prisma } from "@/lib/prisma";

import type { PieceVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { piecesFigees } from "@/features/apporteurs-reseau/tva-pieces";

export type MontantPiece =
  | { genre: "avoir"; htCents: number }
  | {
      genre: "facture";
      htCents: number;
      /** Total HT des avoirs déduits de cette facture (0 : aucun). */
      avoirsHtCents: number;
      netHtCents: number;
    };

export type MontantsPieces = ReadonlyMap<string, MontantPiece>;

export async function lireMontantsPieces(
  apporteurId: string,
  pieces: readonly PieceVue[],
): Promise<MontantsPieces> {
  const out = new Map<string, MontantPiece>();
  const factures = pieces.filter((p) => p.genre === "facture").map((p) => p.numero);
  if (pieces.length === 0) return out;

  const lignes =
    factures.length === 0
      ? []
      : await prisma.commissionApporteur.findMany({
          where: {
            apporteurId,
            autofactureNumero: { in: factures },
            avoirNumero: { not: null },
            statut: { not: "annulee" },
          },
          select: { autofactureNumero: true, avoirNumero: true },
        });
  const avoirsDe = new Map<string, Set<string>>();
  for (const l of lignes) {
    if (!l.autofactureNumero || !l.avoirNumero) continue;
    const s = avoirsDe.get(l.autofactureNumero) ?? new Set<string>();
    avoirsDe.set(l.autofactureNumero, s.add(l.avoirNumero));
  }

  const figees = await piecesFigees(
    [...pieces.map((p) => p.numero), ...lignes.map((l) => l.avoirNumero ?? "")],
    apporteurId,
  );
  const total = (numero: string): number | null => {
    const ht = figees.get(numero)?.totalHtCents;
    return ht === null || ht === undefined ? null : Math.abs(ht);
  };

  for (const p of pieces) {
    const ht = total(p.numero);
    if (ht === null) continue;
    if (p.genre === "avoir") {
      out.set(p.numero, { genre: "avoir", htCents: ht });
      continue;
    }
    const deduits = [...(avoirsDe.get(p.numero) ?? [])].map(total);
    if (deduits.some((a) => a === null)) continue;
    const avoirs = deduits.reduce<number>((s, a) => s + (a ?? 0), 0);
    if (avoirs > ht) continue;
    out.set(p.numero, {
      genre: "facture",
      htCents: ht,
      avoirsHtCents: avoirs,
      netHtCents: ht - avoirs,
    });
  }
  return out;
}
