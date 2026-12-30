/**
 * E-mails non rangés : qui voit quoi. Module PUR, seule source de ces règles pour la page, le filtre,
 * la pastille, les actions et la route « Ouvrir dans Zoho ».
 *
 * L'écran s'ouvre aux rôles qui traitent les dossiers de personnes. La catégorie `dpo-handicap`
 * (possible donnée de santé) est réservée à super_admin et admin, PARTOUT.
 */
import type { Prisma } from "../../../prisma/generated/client";
import { peutOuvrirDossierCandidat } from "@/server/auth/habilitations";
import type { Categorie } from "./categories";
import { CATEGORIES_NON_RANGES, CATEGORIE_SANS_TEXTE } from "./valeurs";

export const CATEGORIE_RESERVEE = CATEGORIE_SANS_TEXTE;

/** `targetType` des traces de cet écran au journal d'activité. */
export const CIBLE_JOURNAL = "EmailNonRange";

type Role = string | null | undefined;

export function peutVoirEmailsNonRanges(role: Role): boolean {
  return peutOuvrirDossierCandidat(role);
}

export function peutVoirCategorieReservee(role: Role): boolean {
  return role === "super_admin" || role === "admin";
}

export function categoriesVisibles(role: Role): Categorie[] {
  if (!peutVoirEmailsNonRanges(role)) return [];
  return CATEGORIES_NON_RANGES.filter(
    (c) => c !== CATEGORIE_RESERVEE || peutVoirCategorieReservee(role),
  );
}

/** La catégorie demandée dans l'adresse ; `null` (aucun filtre) si elle est inconnue ou réservée. */
export function lireCategorie(brut: string | undefined, role: Role): Categorie | null {
  return categoriesVisibles(role).find((c) => c === brut) ?? null;
}

/**
 * Condition à poser dans CHAQUE requête. Liste de ce qui est PERMIS, pas de ce qui est interdit : une
 * catégorie que ce code ne connaît pas reste cachée aux rôles restreints au lieu de leur apparaître.
 */
export function conditionRole(role: Role): Prisma.EmailNonRangeWhereInput {
  return peutVoirCategorieReservee(role) ? {} : { categorie: { in: categoriesVisibles(role) } };
}

/**
 * Condition à poser dans toute lecture d'ensemble du journal d'activité (liste, total, statistiques, activité
 * récente). Une ligne sur un message absent de ses onglets apprendrait à un rôle restreint qu'un message
 * réservé existe : seuls super_admin et admin lisent les traces de cet écran.
 * ⚠️ `targetType` peut être vide : un simple `not` écarterait aussi ces lignes-là.
 */
export function conditionJournal(role: Role): Prisma.ActivityLogWhereInput {
  return peutVoirCategorieReservee(role)
    ? {}
    : { OR: [{ targetType: null }, { targetType: { not: CIBLE_JOURNAL } }] };
}
