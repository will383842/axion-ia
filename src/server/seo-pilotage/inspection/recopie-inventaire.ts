/**
 * Recopie du résultat d'une inspection dans l'inventaire des adresses connues (K4, V2-4 b).
 *
 * Partagée par la rotation (`accesLignes.ecrireLigne`) et l'inspection hors liste : le MÊME motif donne le
 * MÊME code canonique (`motifs/codes.ts`). BEST-EFFORT : table absente (fenêtre « deux conteneurs ») ou
 * toute autre panne ⇒ ignoré, l'inspection continue. Aucune ligne n'est créée ici (l'inventaire est tenu
 * par la tâche `inventaire-urls`) ; aucune suppression.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estTableAbsente } from "../interrupteur";
import { codeMotif, motifDepuisInspection } from "../motifs/codes";

export interface ResultatARecopier {
  readonly couverture: string | null;
  readonly verdict: string | null;
  readonly pageFetchState?: string | null | undefined;
}

type PrismaInventaire = Pick<PrismaClient, "seoUrlConnue">;

export type StatutRecopie = "ecrit" | "inconnue" | "table_absente" | "erreur";

/** Comme `recopierDansInventaire`, mais dit POURQUOI rien n'a été écrit. */
export async function recopierStatut(
  prisma: Partial<PrismaInventaire>,
  adresse: string,
  r: ResultatARecopier,
  quand: Date,
): Promise<StatutRecopie> {
  const table = prisma.seoUrlConnue;
  if (!table) return "table_absente";
  try {
    const ligne = await table.findUnique({ where: { adresse }, select: { dernierCode: true } });
    if (!ligne) return "inconnue";
    // Google n'a rien dit de la couverture : on ne remplace pas un motif connu par du vide.
    const code = motifDepuisInspection({
      coverageState: r.couverture,
      pageFetchState: r.pageFetchState,
    });
    const change = code !== null && ligne.dernierCode !== null && code !== ligne.dernierCode;
    await table.update({
      where: { adresse },
      data: {
        // Le motif affiché doit expliquer le code : s'il ne vient pas du texte de couverture, on le vide.
        ...(code !== null
          ? {
              dernierMotif:
                r.couverture && codeMotif(r.couverture.trim()) === code
                  ? r.couverture.slice(0, 200)
                  : null,
            }
          : r.couverture
            ? { dernierMotif: r.couverture.slice(0, 200) }
            : {}),
        ...(code !== null ? { dernierCode: code.slice(0, 60) } : {}),
        dernierVerdict: r.verdict ? r.verdict.slice(0, 40) : null,
        inspecteLe: quand,
        ...(change ? { codePrecedent: ligne.dernierCode, codeChangeLe: quand } : {}),
      },
    });
    return "ecrit";
  } catch (e) {
    return estTableAbsente(e) ? "table_absente" : "erreur";
  }
}

/** Rend vrai si une ligne de l'inventaire a été mise à jour. */
export async function recopierDansInventaire(
  prisma: Partial<PrismaInventaire>,
  adresse: string,
  r: ResultatARecopier,
  quand: Date,
): Promise<boolean> {
  return (await recopierStatut(prisma, adresse, r, quand)) === "ecrit";
}
