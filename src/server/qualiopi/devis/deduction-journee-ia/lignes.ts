/**
 * Ligne négative typée de la déduction de la Journée IA : les CHAMPS et les CONTRÔLES communs aux
 * deux schémas de ligne (serveur : `champs-classiques.ts`, écran : `devis-edition-lignes.ts`).
 *
 * Règle (plan § 4) : une ligne SANS `type` garde `prixUnitaireHtCents >= 0` (inchangé). Une ligne
 * `type === "deduction_journee_ia"` a une quantité de 1, un prix NÉGATIF, une journée désignée. Au plus une par devis ; sa valeur absolue ne dépasse pas la base de mise en
 * place (le total HT ne devient jamais négatif) ; son taux de TVA est celui des lignes de mise en place (absent comme elles, ou le même).
 *
 * Aucune écriture, aucune horloge : ce module est pur et peut être lu côté écran.
 */
import { z } from "zod";
import { baseMiseEnPlaceCents, TYPE_LIGNE_DEDUCTION, type LigneRegle } from "./regle";

export { TYPE_LIGNE_DEDUCTION } from "./regle";

/** Les deux champs ajoutés à la ligne (optionnels : toute ligne existante reste valide). */
export const champsLigneDeduction = {
  type: z.literal(TYPE_LIGNE_DEDUCTION).optional(),
  journeeDevisId: z.string().uuid().optional(),
};

export interface LigneControlable extends LigneRegle {
  journeeDevisId?: string | undefined;
  tauxTvaPercent?: number | undefined;
}

export const estLigneDeduction = (l: { type?: string | undefined }): boolean =>
  l.type === TYPE_LIGNE_DEDUCTION;

/** Contrôle d'UNE ligne (sans regarder les autres). Rend les messages, vide si la ligne est valide. */
export function problemesLigne(l: LigneControlable): string[] {
  if (!estLigneDeduction(l)) {
    return l.prixUnitaireHtCents >= 0
      ? []
      : ["Le prix unitaire d'une ligne ne peut pas être négatif."];
  }
  const p: string[] = [];
  if (l.quantite !== 1) p.push("La ligne de déduction a une quantité de 1.");
  if (!(l.prixUnitaireHtCents < 0)) p.push("La ligne de déduction a un prix négatif.");
  if (!l.journeeDevisId) p.push("La ligne de déduction désigne le devis de la Journée IA déduite.");
  return p;
}

/** Contrôle de l'ENSEMBLE des lignes d'un devis. Rend les messages, vide si tout est valide. */
export function problemesLignesDeduction(lignes: readonly LigneControlable[]): string[] {
  const deductions = lignes.filter(estLigneDeduction);
  if (deductions.length === 0) return [];
  const p: string[] = [];
  if (deductions.length > 1) p.push("Un devis porte au plus une ligne de déduction de Journée IA.");
  const d = deductions[0];
  if (!d) return p;

  const base = baseMiseEnPlaceCents(lignes);
  const montant = Math.abs(Math.round(d.quantite * d.prixUnitaireHtCents));
  if (montant > base) {
    p.push(
      "La déduction ne peut pas dépasser le prix de mise en place : le total HT serait négatif.",
    );
  }
  // Taux : celui des lignes de mise en place (lignes positives, hors récurrent et déplacements).
  // Une ligne sans taux suit le régime par défaut du devis : la déduction n'en porte pas non plus.
  const miseEnPlace = lignes.filter((l) => !estLigneDeduction(l) && baseMiseEnPlaceCents([l]) > 0);
  const taux = new Set(miseEnPlace.map((l) => l.tauxTvaPercent));
  if (taux.size > 1) {
    p.push(
      "Les lignes de mise en place ont des taux de TVA différents : la déduction est refusée.",
    );
  } else if (taux.size === 1 && !taux.has(d.tauxTvaPercent)) {
    p.push("La ligne de déduction porte le taux de TVA des lignes de mise en place.");
  }
  return p;
}
