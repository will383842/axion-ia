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
 *   · photos-a-valider       : `TeamMember.photoEtat = a_valider`, ou `a_refaire` (fiche non retirée) ;
 *   · passage-quotidien-en-erreur : 1 si le dernier passage `reseau-quotidien` réussi est trop ancien
 *     ou inconnu (`surveillance-passages.ts`, horodatage Redis), sinon 0.
 *
 * FILES LAISSÉES DE CÔTÉ (aucune définition claire dans le code, rien d'inventé) :
 *   · « SIRET à identifier » ; · « retours à vérifier ».
 *
 * Tolère le build stub (`stub.invalid`) : tout vaut 0. Une file en erreur vaut `null` (« Nombre
 * indisponible »), jamais 0 ; les autres files restent lues.
 * Pas de `server-only` (comme `apporteurs-nav-counts.ts`).
 */

import type { Prisma } from "../../../prisma/generated/client";

import { enRetard, lireDernierPassage } from "@/features/apporteurs-reseau/surveillance-passages";
import { prisma } from "@/lib/prisma";
import { compterDemandesNav } from "@/server/admin/demandes-nav-counts";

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
  /** `null` : la lecture a échoué. */
  compte: number | null;
  /** Filtre d'adresse à ajouter à la liste concernée : `?file=<clé>`. */
  filtre: string;
}

export type CompteursATraiter = Readonly<Record<CleFileATraiter, CompteurATraiter>>;

/** Où mène chaque file : l'écran qui liste ses lignes, et le libellé de la ligne « À traiter ». */
export const FICHES_FILES_A_TRAITER: Readonly<
  Record<CleFileATraiter, { libelle: string; chemin: string; aide: string }>
> = {
  "a-qualifier": {
    libelle: "Commissions à qualifier",
    chemin: "/apporteurs/commissions",
    aide: "Une décision de qualification est attendue sur chaque ligne.",
  },
  "a-verser": {
    libelle: "Commissions à verser",
    chemin: "/apporteurs/commissions",
    aide: "Lignes dues, suspendues comprises ; le virement reste à confirmer.",
  },
  "demandes-non-rappelees": {
    libelle: "Demandes de page non rappelées",
    chemin: "/collaborateurs/demandes",
    aide: "Demandes reçues par une page, sans rappel après le délai.",
  },
  "pages-web-a-valider": {
    libelle: "Pages web à valider",
    chemin: "/collaborateurs/a-valider",
    aide: "Fiches en attente de décision (comptes à effacement demandé exclus).",
  },
  "photos-a-valider": {
    libelle: "Photos à examiner",
    chemin: "/collaborateurs/a-valider",
    aide: "Photos en attente d'examen, et photos refusées qui attendent la nouvelle.",
  },
  "passage-quotidien-en-erreur": {
    libelle: "Passage quotidien en erreur",
    chemin: "/apporteurs/a-traiter",
    aide: "Le dernier passage du réseau est trop ancien ou inconnu.",
  },
};

/** Lit la valeur `?file=` d'une adresse : une clé connue, sinon `null` (jamais une erreur). */
export function cleDeFile(valeur: string | string[] | undefined): CleFileATraiter | null {
  const v = Array.isArray(valeur) ? valeur[0] : valeur;
  return (CLES_FILES_A_TRAITER as ReadonlyArray<string>).includes(v ?? "")
    ? (v as CleFileATraiter)
    : null;
}

/** L'adresse d'une file, depuis la base de la console (`/fr/<prefixe>`). */
export function hrefDeFile(base: string, cle: CleFileATraiter): string {
  return `${base}${FICHES_FILES_A_TRAITER[cle].chemin}${filtreDeFile(cle)}`;
}

/** Le total posé sur la pastille du rail : la somme des files, jamais un autre calcul. */
export function totalATraiter(c: CompteursATraiter): number {
  return CLES_FILES_A_TRAITER.reduce((n, cle) => n + (c[cle].compte ?? 0), 0);
}

/**
 * Files dont l'écran ne lit pas `?file=` : le paramètre y serait mort (l'écran montre toute sa liste).
 * `/collaborateurs/demandes` n'a pas de filtre par file ; les autres écrans le lisent (`cleDeFile`).
 */
const FILES_SANS_FILTRE: ReadonlyArray<CleFileATraiter> = ["demandes-non-rappelees"];

/** Le filtre d'adresse d'une file (vide quand l'écran ne le lit pas). */
export function filtreDeFile(cle: CleFileATraiter): string {
  return FILES_SANS_FILTRE.includes(cle) ? "" : `?file=${cle}`;
}

// ── Clauses `where` partagées avec les listes ────────────────────────────────────────────────

/**
 * Décision de Will (16/12) : un compte dont l'effacement est demandé ou fait n'est compté nulle part.
 * Un apporteur : `effaceLe` posé ; une fiche collaborateur : `erasureRequestedAt` posé.
 */
export const APPORTEUR_NON_EFFACE = {
  effaceLe: null,
} as const satisfies Prisma.ApporteurReseauWhereInput;

export const WHERE_COMMISSIONS_A_QUALIFIER = {
  statut: "a_qualifier",
  apporteur: APPORTEUR_NON_EFFACE,
} as const satisfies Prisma.CommissionApporteurWhereInput;

export const WHERE_COMMISSIONS_A_VERSER = {
  statut: "due",
  apporteur: APPORTEUR_NON_EFFACE,
} as const satisfies Prisma.CommissionApporteurWhereInput;

export const WHERE_PAGES_WEB_A_VALIDER = {
  status: "a_valider",
  erasureRequestedAt: null,
} as const satisfies Prisma.TeamMemberWhereInput;

export const WHERE_PHOTOS_A_VALIDER = {
  // « À refaire » aussi : sans cela une fiche en brouillon ou refusée n'apparaît dans aucune liste.
  OR: [{ photoEtat: "a_valider" }, { photoEtat: "a_refaire", status: { not: "retire" } }],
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

function construire(comptes: Record<CleFileATraiter, number | null>): CompteursATraiter {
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
  const panne = () => null;
  const [aQualifier, aVerser, demandes, pages, photos, passage] = await Promise.all([
    prisma.commissionApporteur.count({ where: WHERE_COMMISSIONS_A_QUALIFIER }).catch(panne),
    prisma.commissionApporteur.count({ where: WHERE_COMMISSIONS_A_VERSER }).catch(panne),
    // Le même nombre que le menu « Demandes reçues » et que la file de l'écran ouvert.
    compterDemandesNav(maintenant, prisma, { propagerPanne: true })
      .then((c) => c.maintenant)
      .catch(panne),
    prisma.teamMember.count({ where: WHERE_PAGES_WEB_A_VALIDER }).catch(panne),
    prisma.teamMember.count({ where: WHERE_PHOTOS_A_VALIDER }).catch(panne),
    passageEnErreur(maintenant).catch(panne),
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
