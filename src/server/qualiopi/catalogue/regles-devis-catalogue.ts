/**
 * Règles pures du catalogue côté devis (R0) — NON BRANCHÉES chez les lecteurs (c'est R4).
 * Centimes entiers uniquement, jamais de flottant. Aucun import Prisma.
 */
import { montantsDevis } from "../devis/montants-devis";
import type { ChoixCanonique } from "../devis/offre-calculs";
import type { OffreDevisV1 } from "../devis/offre-devis";
import type { ExtensionLigneProduit, OptionDevisV1 } from "./fiche-produit";

const NATURES_FORMATION: readonly string[] = ["formation", "journee"];

export interface LignePourFormation extends ExtensionLigneProduit {
  readonly designation?: string;
}

/**
 * Vrai si l'activité est « formation », si une ligne a une nature formation/journée, ou si le
 * produit (photo) ou l'un de ses composants est une formation. Une ligne libre sans nature : faux.
 */
export function contientFormation(
  lignes: readonly LignePourFormation[],
  activite: string | null | undefined,
): boolean {
  if (activite === "formation") return true;
  return lignes.some(
    (l) =>
      (l.nature !== undefined && NATURES_FORMATION.includes(l.nature)) ||
      l.produit?.nature === "formation" ||
      (l.produit?.composants ?? []).some((c) => c.nature === "formation"),
  );
}

/** Choix du client scellé : `ChoixCanonique` (devis à formules) et/ou options choisies. */
export type ChoixRetenuDevis = Partial<ChoixCanonique> & {
  readonly options?: readonly { readonly code: string; readonly quantite: number }[];
};

export interface DevisPourMontantRetenu {
  readonly montantTotalHtCents: number;
  readonly lignes?: Parameters<typeof montantsDevis>[0]["lignes"];
  readonly offre?: OffreDevisV1 | null;
  readonly options?: readonly OptionDevisV1[] | null;
  readonly choixRetenu?: ChoixRetenuDevis | null;
}

/**
 * Montant HT (centimes) retenu :
 *  - `choixRetenu` posé : devis à formules → le montant de la formule choisie (`montantsDevis`) ;
 *    sinon base + options choisies × quantité ;
 *  - sinon : `montantTotalHtCents` + deltas des options cochées par défaut × 1.
 * Ancien devis (ni options ni choix) : `montantTotalHtCents` inchangé.
 */
export function montantRetenuDevis(devis: DevisPourMontantRetenu): number {
  const offre = devis.offre ?? null;
  const choix = devis.choixRetenu ?? null;

  if (choix !== null && offre !== null && choix.formule !== undefined) {
    return montantsDevis({
      offre,
      lignes: devis.lignes ?? [],
      montantTotalHtCents: devis.montantTotalHtCents,
      choix: {
        formule: choix.formule,
        automatisationsRetenues: choix.automatisationsRetenues ?? [],
      },
    }).montantTotalHtCents;
  }

  const options = devis.options ?? [];
  let total = devis.montantTotalHtCents;
  if (choix?.options !== undefined) {
    for (const c of choix.options) {
      const opt = options.find((o) => o.code === c.code);
      if (!opt) throw new RangeError(`Option choisie inconnue : ${c.code}.`);
      if (!Number.isInteger(c.quantite) || c.quantite < 0 || c.quantite > opt.quantiteMax) {
        throw new RangeError(`Quantité invalide pour l'option ${c.code} : ${c.quantite}.`);
      }
      total += opt.deltaHtCents * c.quantite;
    }
  } else if (choix === null) {
    for (const o of options) if (o.cocheParDefaut) total += o.deltaHtCents;
  }
  return total;
}
