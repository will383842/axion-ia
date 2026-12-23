// Fiche locale par département (LOCAL-1, 1.7) : lecture et écriture dans la base de connaissances.
//
// Une fiche = une `KnowledgeEntry` (slug `fiche-departement-<code>`, type `dept_brief`, domaine `commercial`,
// audience `team`, confidentialité `internal`) et sa traduction `fr` dont `bodyJson` porte la fiche.
// Pas de migration. Pas de `server-only`, pas de `next/*` : lu par l'app et par le worker.
//
// Règles tenues ici :
//  - toute lecture est validée par Zod : un JSON invalide rend `null` ;
//  - une fiche publiée n'est JAMAIS remplacée, ni par un brouillon ni par une autre fiche publiée ;
//  - une fiche archivée, ou supprimée (`deletedAt`), est une fiche retirée à la main : jamais réécrite ;
//  - l'écriture se fait sous un verrou consultatif par slug, posé AVANT de lire l'état ;
//  - `expiresAt` n'est JAMAIS posé (la politique de rétention archiverait la fiche) : seul `reviewDueAt` l'est.

import { prisma } from "@/lib/prisma";
import {
  FicheDepartementSchema,
  PREFIXE_SLUG_FICHE,
  codeDepuisSlugFiche,
  codeValide,
  lireFicheJson,
  resumeTexteFiche,
  slugFicheDepartement,
  type FicheDepartement,
} from "./schema";

export type StatutFiche = "published" | "draft" | "archived";

export interface EtatFiche {
  statut: StatutFiche;
  /** La fiche lue ; `null` si le JSON de la base n'a pas la forme attendue. */
  fiche: FicheDepartement | null;
}

export type ResultatEnregistrement =
  | { ecrit: true; statut: "published" | "draft" }
  | {
      ecrit: false;
      raison: "archivee" | "publiee_existante" | "code_invalide" | "forme_invalide" | "stub";
    };

/** Relecture de la fiche prévue 12 mois après l'écriture. */
export const MOIS_AVANT_RELECTURE = 12;

function isStubBuild(): boolean {
  return process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
}

function statutDepuisBase(s: string): StatutFiche | null {
  if (s === "published") return "published";
  if (s === "draft") return "draft";
  if (s === "archived") return "archived";
  return null;
}

const SELECTION = {
  status: true,
  translations: { where: { locale: "fr" as const }, select: { bodyJson: true }, take: 1 },
} as const;

/** État d'une fiche (tout statut) ; `null` si aucune entrée, code inconnu, base indisponible ou build. */
export async function lireEtatFiche(code: string): Promise<EtatFiche | null> {
  if (!codeValide(code) || isStubBuild()) return null;
  try {
    const e = await prisma.knowledgeEntry.findUnique({
      where: { slug: slugFicheDepartement(code) },
      select: { ...SELECTION, deletedAt: true },
    });
    if (!e) return null;
    // Une entrée supprimée est une fiche retirée à la main : rendue « archivée », pour qu'aucune recherche
    // payante ne soit relancée dessus.
    if (e.deletedAt) return { statut: "archived", fiche: null };
    const statut = statutDepuisBase(e.status);
    if (statut === null) return null;
    return { statut, fiche: lireFicheJson(e.translations[0]?.bodyJson) };
  } catch {
    return null;
  }
}

/** La fiche publiée et valide d'un département, sinon `null` (jamais une exception). */
export async function lireFichePubliee(code: string): Promise<FicheDepartement | null> {
  const etat = await lireEtatFiche(code);
  if (!etat || etat.statut !== "published" || !etat.fiche) return null;
  // Une fiche rangée sous un autre code que son slug est refusée.
  return etat.fiche.code === code ? etat.fiche : null;
}

/** Comme `departementsAvecFichePubliee`, mais LÈVE si la base ne répond pas (« vide » et « illisible » distincts). */
export async function lireCodesFichesPubliees(): Promise<string[]> {
  const lignes = await prisma.knowledgeEntry.findMany({
    where: {
      slug: { startsWith: PREFIXE_SLUG_FICHE },
      type: "dept_brief",
      status: "published",
      deletedAt: null,
    },
    select: {
      slug: true,
      translations: { where: { locale: "fr" }, select: { bodyJson: true }, take: 1 },
    },
    take: 200,
  });
  const codes: string[] = [];
  for (const l of lignes) {
    const code = codeDepuisSlugFiche(l.slug);
    const fiche = lireFicheJson(l.translations[0]?.bodyJson);
    if (code && fiche && fiche.code === code) codes.push(code);
  }
  return codes.sort();
}

/** Codes des départements dont la fiche est publiée et lisible. Vide en cas de panne. */
export async function departementsAvecFichePubliee(): Promise<string[]> {
  if (isStubBuild()) return [];
  try {
    return await lireCodesFichesPubliees();
  } catch {
    return [];
  }
}

function plusDouzeMois(d: Date): Date {
  const r = new Date(d);
  r.setUTCMonth(r.getUTCMonth() + MOIS_AVANT_RELECTURE);
  return r;
}

/**
 * Écrit la fiche (entrée et traduction dans une transaction). La décision « on n'écrase pas » est prise DANS la
 * transaction, sur la ligne relue. Ne lève pas pour un refus de règle : le résultat le dit.
 */
export async function enregistrerFiche(
  fiche: FicheDepartement,
  statut: "published" | "draft",
  maintenant: Date = new Date(),
): Promise<ResultatEnregistrement> {
  if (!codeValide(fiche.code)) return { ecrit: false, raison: "code_invalide" };
  // Une fiche que le schéma rejette serait écrite puis illisible, et « publiée jamais remplacée » la figerait.
  if (!FicheDepartementSchema.safeParse(fiche).success) {
    return { ecrit: false, raison: "forme_invalide" };
  }
  if (isStubBuild()) return { ecrit: false, raison: "stub" };
  const slug = slugFicheDepartement(fiche.code);
  const titre = `Fiche locale du département ${fiche.code}`;
  const corps = resumeTexteFiche(fiche);

  return prisma.$transaction(async (tx) => {
    // Verrou consultatif par slug (même procédé que `plafonds.ts`), AVANT de lire l'état : deux écritures
    // simultanées, ou une mise à l'écart à la main entre la lecture et l'écriture, ne se croisent plus.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fiche_departement_ecriture:${slug}`}))`;
    const existante = await tx.knowledgeEntry.findUnique({
      where: { slug },
      select: { id: true, status: true, deletedAt: true },
    });
    if (existante?.deletedAt || existante?.status === "archived") {
      return { ecrit: false, raison: "archivee" } as const;
    }
    if (existante?.status === "published") {
      return { ecrit: false, raison: "publiee_existante" } as const;
    }
    const commun = {
      status: statut,
      pipelineStage: statut,
      publishedAt: statut === "published" ? maintenant : null,
      reviewDueAt: plusDouzeMois(maintenant),
    } as const;
    const entree = await tx.knowledgeEntry.upsert({
      where: { slug },
      create: {
        slug,
        type: "dept_brief",
        domain: "commercial",
        audience: "team",
        confidentiality: "internal",
        ...commun,
      },
      // `expiresAt` n'apparaît nulle part : la rétention archiverait la fiche à l'échéance.
      update: { ...commun },
      select: { id: true },
    });
    await tx.knowledgeTranslation.upsert({
      where: { locale_slug: { locale: "fr", slug } },
      create: {
        entryId: entree.id,
        locale: "fr",
        slug,
        title: titre,
        body: corps,
        bodyText: corps,
        bodyJson: fiche,
      },
      update: { title: titre, body: corps, bodyText: corps, bodyJson: fiche },
    });
    return { ecrit: true, statut } as const;
  });
}
