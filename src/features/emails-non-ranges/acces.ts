/**
 * E-mails non rangés : qui voit quoi. Module PUR, seule source de ces règles pour la page, le filtre,
 * la pastille, les actions et la route « Ouvrir dans Zoho ».
 *
 * L'écran s'ouvre aux rôles qui traitent les dossiers de personnes. La catégorie `dpo-handicap`
 * (possible donnée de santé) est réservée à super_admin et admin, PARTOUT.
 */
import type { Prisma } from "../../../prisma/generated/client";
import { peutOuvrirDossierCandidat } from "@/server/auth/habilitations";
import { CATEGORIES_NON_RANGES } from "./valeurs";

export type CategorieEmail = (typeof CATEGORIES_NON_RANGES)[number];

export const CATEGORIE_RESERVEE = "dpo-handicap" satisfies CategorieEmail;

/** Dans l'ordre du filtre. */
export const CATEGORIES = {
  "client-prospect": { une: "Client ou prospect", filtre: "Clients et prospects" },
  candidature: { une: "Candidature", filtre: "Candidatures" },
  "partenaire-presse": { une: "Partenaire ou presse", filtre: "Partenaires et presse" },
  [CATEGORIE_RESERVEE]: {
    une: "Données personnelles ou handicap",
    filtre: "Données personnelles et handicap",
  },
  autre: { une: "Autre", filtre: "Autres" },
} as const satisfies Record<CategorieEmail, { une: string; filtre: string }>;

type Role = string | null | undefined;

export function peutVoirEmailsNonRanges(role: Role): boolean {
  return peutOuvrirDossierCandidat(role);
}

export function peutVoirCategorieReservee(role: Role): boolean {
  return role === "super_admin" || role === "admin";
}

export function categoriesVisibles(role: Role): CategorieEmail[] {
  if (!peutVoirEmailsNonRanges(role)) return [];
  const toutes = Object.keys(CATEGORIES) as CategorieEmail[];
  return peutVoirCategorieReservee(role) ? toutes : toutes.filter((c) => c !== CATEGORIE_RESERVEE);
}

/** La catégorie demandée dans l'adresse ; `null` (aucun filtre) si elle est inconnue ou réservée. */
export function lireCategorie(brut: string | undefined, role: Role): CategorieEmail | null {
  return categoriesVisibles(role).find((c) => c === brut) ?? null;
}

/**
 * Condition à poser dans CHAQUE requête. Liste de ce qui est PERMIS, pas de ce qui est interdit : une
 * catégorie que ce code ne connaît pas reste cachée aux rôles restreints au lieu de leur apparaître.
 */
export function conditionRole(role: Role): Prisma.EmailNonRangeWhereInput {
  return peutVoirCategorieReservee(role) ? {} : { categorie: { in: categoriesVisibles(role) } };
}
