/**
 * Lignes stockées (JSON) d'un devis CLASSIQUE → lignes du formulaire `DevisForm` (mode édition).
 *
 * Schéma STRICT : une ligne porteuse d'un champ que le formulaire ne sait pas représenter (par
 * exemple un taux de TVA propre à la ligne) rend l'ensemble illisible. Mieux vaut ne pas ouvrir
 * le formulaire que d'enregistrer en silence un devis amputé : jamais d'écrasement.
 */

import { z } from "zod";
import {
  champsLigneDeduction,
  estLigneDeduction,
  problemesLigne,
  problemesLignesDeduction,
} from "@/server/qualiopi/devis/deduction-journee-ia/lignes";

/** Ligne telle que le formulaire la manipule (tout en chaînes, sauf le drapeau). */
export interface LigneFormulaire {
  designation: string;
  quantite: string;
  prixUnitaireHtCents: string;
  offreTierId: string;
  offreCode: string;
  designationDepuisOffre: boolean;
}

const ligneStockeeSchema = z
  .object({
    designation: z.string().min(1).max(500),
    quantite: z.number().positive(),
    // Négatif seulement pour la ligne typée de déduction (contrôle plus bas, comme côté serveur).
    prixUnitaireHtCents: z.number().int(),
    // Un taux propre à la ligne reste refusé par le formulaire, SAUF sur la ligne de déduction,
    // qui peut le porter (elle est lue par `separerDeduction`, jamais par le formulaire).
    tauxTvaPercent: z.number().min(0).max(100).optional(),
    offreTierId: z.string().max(80).optional(),
    offreCode: z.string().max(40).optional(),
    ...champsLigneDeduction,
  })
  .strict()
  .superRefine((l, ctx) => {
    for (const message of problemesLigne(l)) {
      ctx.addIssue({ code: "custom", path: ["prixUnitaireHtCents"], message });
    }
    if (!estLigneDeduction(l) && l.tauxTvaPercent !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["tauxTvaPercent"],
        message: "Un taux de TVA propre à la ligne n'est pas représentable dans le formulaire.",
      });
    }
  });

const lignesStockeesSchema = z
  .array(ligneStockeeSchema)
  .min(1)
  .superRefine((lignes, ctx) => {
    for (const message of problemesLignesDeduction(lignes)) {
      ctx.addIssue({ code: "custom", message });
    }
  });

/** La ligne de déduction d'un devis, telle que stockée (les écrans D5 la lisent ici). */
export interface LigneDeductionStockee {
  designation: string;
  prixUnitaireHtCents: number;
  tauxTvaPercent?: number;
  journeeDevisId: string;
}

/**
 * Sépare la ligne de déduction (s'il y en a une) des lignes ordinaires. `null` si les lignes sont
 * illisibles. Le formulaire n'édite JAMAIS la ligne de déduction : elle se pose et se retire par
 * son bloc dédié (PR D5), jamais par une saisie libre.
 */
export function separerDeduction(
  brut: unknown,
): { lignes: LigneFormulaire[]; deduction: LigneDeductionStockee | null } | null {
  const r = lignesStockeesSchema.safeParse(brut);
  if (!r.success) return null;
  const ordinaires = r.data.filter((l) => !estLigneDeduction(l));
  const d = r.data.find((l) => estLigneDeduction(l));
  return {
    lignes: versFormulaire(ordinaires),
    deduction:
      d && d.journeeDevisId
        ? {
            designation: d.designation,
            prixUnitaireHtCents: d.prixUnitaireHtCents,
            ...(d.tauxTvaPercent !== undefined ? { tauxTvaPercent: d.tauxTvaPercent } : {}),
            journeeDevisId: d.journeeDevisId,
          }
        : null,
  };
}

/**
 * `null` si les lignes stockées sont illisibles (le formulaire ne doit alors pas s'ouvrir) OU
 * portent une ligne de déduction : il l'écraserait en silence (voir `separerDeduction`).
 */
export function lignesVersFormulaire(brut: unknown): LigneFormulaire[] | null {
  const r = lignesStockeesSchema.safeParse(brut);
  if (!r.success) return null;
  if (r.data.some((l) => estLigneDeduction(l))) return null;
  return versFormulaire(r.data);
}

function versFormulaire(
  lignes: ReadonlyArray<z.infer<typeof ligneStockeeSchema>>,
): LigneFormulaire[] {
  return lignes.map((l) => ({
    designation: l.designation,
    quantite: String(l.quantite),
    prixUnitaireHtCents: String(l.prixUnitaireHtCents),
    offreTierId: l.offreTierId ?? "",
    offreCode: l.offreCode ?? "",
    designationDepuisOffre: false,
  }));
}
