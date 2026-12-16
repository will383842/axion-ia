/**
 * F2 (lot L4) : catégories OUVERTES. Une catégorie de fiche valide = la liste figée du code
 * (`TEAM_CATEGORIES`) ∪ les types ACTIFS de `team_member_types` (créés en console). Base absente ou en
 * erreur : la liste figée seule (`lireTypesCollaborateur` retombe sur le repli).
 * Les invitations au questionnaire restent sur la liste figée : un questionnaire n'existe que pour elle.
 */
import { TEAM_CATEGORIES } from "@/lib/equipe/donnees";
import { lireTypesCollaborateur } from "@/lib/equipe/types-collaborateur";

export interface CategorieChoix {
  readonly slug: string;
  readonly libelle: string;
}

/** Choix de la console : types de la base (libellé interne), puis la liste figée qui manquerait. */
export async function categoriesEquipeValides(): Promise<CategorieChoix[]> {
  const types = await lireTypesCollaborateur();
  const out: CategorieChoix[] = types.map((t) => ({ slug: t.slug, libelle: t.libelleInterne }));
  for (const c of TEAM_CATEGORIES) {
    if (!out.some((o) => o.slug === c.slug)) out.push({ slug: c.slug, libelle: c.singulier });
  }
  return out;
}

/** Vrai si `categorie` est valide ; `actuelle` (catégorie déjà enregistrée) reste toujours permise. */
export async function categorieEquipeValide(
  categorie: string,
  actuelle?: string | null,
): Promise<boolean> {
  if (actuelle && categorie === actuelle) return true;
  return (await categoriesEquipeValides()).some((c) => c.slug === categorie);
}
