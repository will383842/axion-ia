/**
 * Compteurs « À traiter » de la console apporteurs (lot IMP-04, lecture seule).
 *
 * Une seule fonction serveur, `compteursATraiter()`, rend pour chaque file son compte et un filtre
 * d'adresse (`?file=<clé>`) que les listes liront plus tard (IMP-17, IMP-20). Aucun écran, aucune
 * entrée de menu, aucune écriture. Des `count` Prisma, SAUF `demandes-non-rappelees` : la fonction
 * réutilisée (`compterPastilleDemandes`) lit au plus 500 demandes (`findMany`) puis filtre en mémoire
 * (seuil « jour ouvré, 18 h » non exprimable en `where`), plafond compris.
 *
 * La clause `where` de chaque file est EXPORTÉE pour que la liste filtrée (IMP-17, IMP-20) s'appuie
 * sur la même définition. ⚠️ Aucune liste ne l'importe encore : écarts constatés au 16/12/2026 —
 *   · `/collaborateurs/a-valider` lit `status = a_valider` SANS exclure `erasureRequestedAt` (ce
 *     compteur l'exclut, comme la pastille `collaborateurs-nav-counts.ts`) ;
 *   · la liste des demandes date la pastille par `submittedAt ?? creeAt`, la pastille par `creeAt` ;
 *   · `a-verser` compte des LIGNES `due` (carte « Dues »), pas des autofactures distinctes comme la
 *     pastille « virements » (`apporteurs-nav-counts.ts`) ; commissions suspendues comprises.
 *
 * FILES RETENUES (définition claire dans le code) :
 *   · a-qualifier   : commissions `a_qualifier` (onglet « À qualifier » de /apporteurs/commissions) ;
 *   · a-verser      : commissions `due` (carte « Dues » du même écran) ;
 *   · demandes-non-rappelees : `compterPastilleDemandes` (collaborateurs/demandes), réutilisée telle quelle ;
 *   · pages-web-a-valider    : fiches `TeamMember` au statut `a_valider` (pastille « Collaborateurs ») ;
 *   · photos-a-valider       : `TeamMember.photoEtat = a_valider` ;
 *   · passage-quotidien-en-erreur : 1 si le dernier passage `reseau-quotidien` réussi est trop ancien
 *     ou inconnu (`surveillance-passages.ts`, horodatage Redis), sinon 0.
 *
 * FILES LAISSÉES DE CÔTÉ (aucune définition claire dans le code, rien d'inventé) :
 *   · « SIRET à identifier » ; · « retours à vérifier ».
 *
 * Tolère le build stub (`stub.invalid`) : tout vaut 0. Fail-soft : une file en erreur retombe à 0.
 * Pas de `server-only` (comme `apporteurs-nav-counts.ts`).
 */

import type { Prisma } from "../../../prisma/generated/client";

import { enRetard, lireDernierPassage } from "@/features/apporteurs-reseau/surveillance-passages";
import { prisma } from "@/lib/prisma";
import { compterPastilleDemandes } from "@/server/equipe/demandes/console";

export const CLES_FILES_A_TRAITER = [
  "a-qualifier",
  "a-verser",
  "demandes-non-rappelees",
  "pages-web-a-valider",
  "photos-a-valider",
  "passage-quotidien-en-erreur",
] as const;

export type CleFileATraiter = (typeof CLES_FILES_A_TRAITER)[number];

export interface CompteurATraiter {
  cle: CleFileATraiter;
  compte: number;
  /** Filtre d'adresse à ajouter à la liste concernée : `?file=<clé>`. */
  filtre: string;
}

export type CompteursATraiter = Readonly<Record<CleFileATraiter, CompteurATraiter>>;

/** Le filtre d'adresse d'une file. */
export function filtreDeFile(cle: CleFileATraiter): string {
  return `?file=${cle}`;
}

// ── Clauses `where` partagées avec les listes ────────────────────────────────────────────────

export const WHERE_COMMISSIONS_A_QUALIFIER = {
  statut: "a_qualifier",
} as const satisfies Prisma.CommissionApporteurWhereInput;

export const WHERE_COMMISSIONS_A_VERSER = {
  statut: "due",
} as const satisfies Prisma.CommissionApporteurWhereInput;

export const WHERE_PAGES_WEB_A_VALIDER = {
  status: "a_valider",
  erasureRequestedAt: null,
} as const satisfies Prisma.TeamMemberWhereInput;

export const WHERE_PHOTOS_A_VALIDER = {
  photoEtat: "a_valider",
  erasureRequestedAt: null,
} as const satisfies Prisma.TeamMemberWhereInput;

// ── Lecture ──────────────────────────────────────────────────────────────────────────────────

function vide(): CompteursATraiter {
  return construire({
    "a-qualifier": 0,
    "a-verser": 0,
    "demandes-non-rappelees": 0,
    "pages-web-a-valider": 0,
    "photos-a-valider": 0,
    "passage-quotidien-en-erreur": 0,
  });
}

function construire(comptes: Record<CleFileATraiter, number>): CompteursATraiter {
  const sortie = {} as Record<CleFileATraiter, CompteurATraiter>;
  for (const cle of CLES_FILES_A_TRAITER) {
    sortie[cle] = { cle, compte: comptes[cle], filtre: filtreDeFile(cle) };
  }
  return sortie;
}

async function passageEnErreur(maintenant: Date): Promise<number> {
  if (process.env["REDIS_URL"]?.includes("stub.invalid")) return 0;
  const dernier = await lireDernierPassage("reseau-quotidien");
  return enRetard(dernier, "reseau-quotidien", maintenant) ? 1 : 0;
}

export async function compteursATraiter(maintenant: Date = new Date()): Promise<CompteursATraiter> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return vide();
  const [aQualifier, aVerser, demandes, pages, photos, passage] = await Promise.all([
    prisma.commissionApporteur.count({ where: WHERE_COMMISSIONS_A_QUALIFIER }).catch(() => 0),
    prisma.commissionApporteur.count({ where: WHERE_COMMISSIONS_A_VERSER }).catch(() => 0),
    compterPastilleDemandes(maintenant).catch(() => 0),
    prisma.teamMember.count({ where: WHERE_PAGES_WEB_A_VALIDER }).catch(() => 0),
    prisma.teamMember.count({ where: WHERE_PHOTOS_A_VALIDER }).catch(() => 0),
    passageEnErreur(maintenant).catch(() => 0),
  ]);
  return construire({
    "a-qualifier": aQualifier,
    "a-verser": aVerser,
    "demandes-non-rappelees": demandes,
    "pages-web-a-valider": pages,
    "photos-a-valider": photos,
    "passage-quotidien-en-erreur": passage,
  });
}
