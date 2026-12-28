/**
 * Les parts d'un dossier de financement, telles que la console les montre : qui paie, combien, et ce
 * qu'une facture vivante engage déjà. La règle d'engagement est celle de `dossier-financement.ts`.
 */
import type { Prisma } from "../../../../prisma/generated/client";
import { estEngagee, montantEngageCents, SELECT_FACTURE_ENGAGEANTE } from "./dossier-financement";
import { PAYEUR_LABELS } from "./labels";

export const SELECT_PART_DOSSIER = {
  id: true,
  payeurType: true,
  payeurNom: true,
  montantAttenduCents: true,
  factureFormationId: true,
  factureFormation: { select: SELECT_FACTURE_ENGAGEANTE },
} satisfies Prisma.DossierPayeurSelect;

export interface PartDossier {
  id: string;
  /** « OPCO (Atlas) », « France Travail ». */
  payeur: string;
  montantCents: number;
  /** HT encore facturé ; `null` : aucune facture vivante n'engage cette part. */
  factureCents: number | null;
}

export function partDossier(
  p: Prisma.DossierPayeurGetPayload<{ select: typeof SELECT_PART_DOSSIER }>,
): PartDossier {
  const type = PAYEUR_LABELS[p.payeurType];
  const engagee = p.factureFormationId !== null && estEngagee(p);
  return {
    id: p.id,
    payeur: p.payeurNom.startsWith(type) ? p.payeurNom : `${type} (${p.payeurNom})`,
    montantCents: p.montantAttenduCents,
    factureCents: engagee ? montantEngageCents(p) : null,
  };
}
