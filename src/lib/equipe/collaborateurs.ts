/**
 * Lecteurs publics des collaborateurs (`TeamMember`) — SEUL point d'entrée des pages publiques.
 *
 * Contrat de build (AGENTS.md, stubs) : sur la base stub (`stub.invalid`) les lecteurs rendent
 * `null` / `[]` SANS appeler Prisma ; une table absente (P2021, migration pas encore passée) donne
 * aussi du vide. Aucun `$queryRaw`. Ne lit que les champs publics, statut « publie » seulement,
 * hors demande d'effacement. Aucun contact (e-mail chiffré, hash, jeton de retrait, note de preuve).
 */
import { prisma } from "@/lib/prisma";
import { SLUG_DIRIGEANT_PRINCIPAL } from "./regles";
import type { MembrePublic } from "./depuis-membre";
import { photoEnAttenteDeValidation } from "./photo-publique";
import { lireSimilarites } from "@/server/equipe/textes/similarites";
import { estSlugRedirige } from "./redirections";
import { moisArrivee, type MoisArrivee } from "./depuis-mois";

export type { MembrePublic } from "./depuis-membre";

/** Test identique à `src/lib/cities.ts`. */
export function isStubDatabase(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

const SELECT_PUBLIC = {
  // Lu pour retrouver la similarité de la fiche seulement ; retiré avant de rendre la fiche.
  id: true,
  slug: true,
  category: true,
  firstName: true,
  organizationName: true,
  jobTitle: true,
  headline: true,
  bioMd: true,
  skills: true,
  languages: true,
  categoryAnswers: true,
  questionnaireVersion: true,
  linkedinUrl: true,
  websiteUrl: true,
  citySlug: true,
  afficherVille: true,
  departmentCode: true,
  locationLabel: true,
  latitude: true,
  longitude: true,
  showOnMap: true,
  photoKind: true,
  photoUrl256: true,
  photoUrl1024: true,
  photoAlt: true,
  photoConsentAt: true,
  linkedinConsentAt: true,
  publishedAt: true,
  updatedAt: true,
  // Lus pour la règle « photo validée » seulement ; retirés avant de rendre la fiche (`sansChampsDeValidation`).
  apporteurReseauId: true,
  photoValideeAt: true,
} as const;

type LigneBrute = MembrePublic & {
  id: string;
  apporteurReseauId: string | null;
  photoValideeAt: Date | null;
};

/**
 * Lot 39 : la photo d'une fiche liée à un apporteur ne s'affiche qu'une fois VALIDÉE par un administrateur.
 * Tant qu'elle ne l'est pas, la fiche se rend avec l'avatar (aucun accord photo, aucune URL) ; le lien vers le
 * dossier et la date de validation ne sortent jamais d'ici.
 */
function sansChampsDeValidation(
  l: LigneBrute,
  similarites: ReadonlyMap<string, number> = new Map(),
): MembrePublic {
  const { id, apporteurReseauId, photoValideeAt, ...reste } = l;
  const membre: MembrePublic = { ...reste, similariteMax: similarites.get(id) ?? null };
  if (!photoEnAttenteDeValidation({ apporteurReseauId, photoValideeAt })) return membre;
  return {
    ...membre,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
  };
}

const PUBLIE = { status: "publie", erasureRequestedAt: null } as const;

function estTableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

async function ouVide<T>(vide: T, lecture: () => Promise<T>): Promise<T> {
  if (isStubDatabase()) return vide;
  try {
    return await lecture();
  } catch (e) {
    if (estTableAbsente(e)) return vide;
    throw e;
  }
}

export function getPublishedMember(slug: string): Promise<MembrePublic | null> {
  return ouVide<MembrePublic | null>(null, async () => {
    const m = await prisma.teamMember.findFirst({
      where: { slug, ...PUBLIE },
      select: SELECT_PUBLIC,
    });
    if (!m) return null;
    const ligne = m as unknown as LigneBrute;
    return sansChampsDeValidation(ligne, await lireSimilarites([ligne.id]));
  });
}

/**
 * Repères de la fiche publique hors colonnes de `TeamMember` : identifiant (pour lire les textes en vigueur)
 * et année et mois d'arrivée (contresignature du contrat par Axion-IA.com). Tolérant au stub et à la table absente.
 */
export function lireReperesFiche(slug: string): Promise<{
  memberId: string;
  anneeArrivee: number | null;
  arriveeMois: MoisArrivee | null;
} | null> {
  return ouVide<{
    memberId: string;
    anneeArrivee: number | null;
    arriveeMois: MoisArrivee | null;
  } | null>(null, async () => {
    const m = await prisma.teamMember.findFirst({
      where: { slug, ...PUBLIE },
      select: { id: true, apporteurReseauId: true },
    });
    if (!m) return null;
    if (!m.apporteurReseauId) return { memberId: m.id, anneeArrivee: null, arriveeMois: null };
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: m.apporteurReseauId },
      select: { signeParSocieteAt: true },
    });
    const arriveeMois = moisArrivee(a?.signeParSocieteAt);
    return { memberId: m.id, anneeArrivee: arriveeMois?.annee ?? null, arriveeMois };
  });
}

/**
 * Mois d'arrivée (contresignature du contrat par Axion-IA.com) de plusieurs fiches publiées, par adresse.
 * Deux requêtes pour toute la liste. Fiche sans apporteur ou sans contresignature : absente du résultat.
 * Tolérant au stub et à la table absente (résultat vide).
 */
export function lireMoisArriveeParSlug(
  slugs: readonly string[],
): Promise<Map<string, MoisArrivee>> {
  return ouVide<Map<string, MoisArrivee>>(new Map(), async () => {
    const out = new Map<string, MoisArrivee>();
    if (slugs.length === 0) return out;
    const membres = await prisma.teamMember.findMany({
      where: { slug: { in: [...slugs] }, ...PUBLIE, apporteurReseauId: { not: null } },
      select: { slug: true, apporteurReseauId: true },
    });
    const ids = membres.flatMap((m) => (m.apporteurReseauId ? [m.apporteurReseauId] : []));
    if (ids.length === 0) return out;
    const apporteurs = await prisma.apporteurReseau.findMany({
      where: { id: { in: ids }, signeParSocieteAt: { not: null } },
      select: { id: true, signeParSocieteAt: true },
    });
    const parId = new Map(apporteurs.map((a) => [a.id, a.signeParSocieteAt]));
    for (const m of membres) {
      const mois = moisArrivee(m.apporteurReseauId ? parId.get(m.apporteurReseauId) : null);
      if (mois) out.set(m.slug, mois);
    }
    return out;
  });
}

export function listPublishedMembers(): Promise<MembrePublic[]> {
  return ouVide<MembrePublic[]>([], async () => {
    const l = await prisma.teamMember.findMany({
      where: { ...PUBLIE, slug: { not: SLUG_DIRIGEANT_PRINCIPAL } },
      select: SELECT_PUBLIC,
      orderBy: [{ sortOrder: "asc" }, { firstName: "asc" }],
    });
    const lignes = l as unknown as LigneBrute[];
    // Une seule requête de plus pour toute la liste.
    const similarites =
      lignes.length > 0 ? await lireSimilarites(lignes.map((x) => x.id)) : new Map();
    return lignes.map((x) => sansChampsDeValidation(x, similarites));
  });
}

export interface PointCarteMembre {
  slug: string;
  firstName: string;
  category: string;
  citySlug: string | null;
  afficherVille: boolean;
  locationLabel: string | null;
  departmentCode: string | null;
  latitude: number | null;
  longitude: number | null;
}

export function listMapPoints(): Promise<PointCarteMembre[]> {
  return ouVide<PointCarteMembre[]>([], async () => {
    const l = await prisma.teamMember.findMany({
      where: { ...PUBLIE, showOnMap: true },
      select: {
        slug: true,
        firstName: true,
        category: true,
        citySlug: true,
        afficherVille: true,
        locationLabel: true,
        departmentCode: true,
        latitude: true,
        longitude: true,
      },
      orderBy: [{ sortOrder: "asc" }, { firstName: "asc" }],
    });
    return l;
  });
}

export type FicheEquipeResolue =
  | { type: "williams" }
  | { type: "membre"; membre: MembrePublic }
  | { type: "auteur"; profil: NonNullable<Awaited<ReturnType<typeof lireAuteur>>> }
  | { type: "deplace"; slug: string }
  | { type: "retire" }
  | null;

function lireAuteur(slug: string) {
  return prisma.authorProfile.findUnique({ where: { slug } });
}

/**
 * Ordre de résolution de `/equipe/[slug]` : (1) « williams » STATIQUE (jamais la base) ;
 * (2) `TeamMember` publié ; (2 bis) ancienne adresse d'un membre publié (`deplace`) ; (3) `AuthorProfile`
 * actif (Manon) ; (4) adresse d'une page retirée ou effacée (`retire`, par empreinte) ; sinon null (404).
 */
export async function resoudreFicheEquipe(slug: string): Promise<FicheEquipeResolue> {
  if (slug === SLUG_DIRIGEANT_PRINCIPAL) return { type: "williams" };
  const membre = await getPublishedMember(slug);
  if (membre) return { type: "membre", membre };
  const actuel = await ouVide<{ slug: string } | null>(null, () =>
    prisma.teamMember.findFirst({
      where: { previousSlugs: { has: slug }, ...PUBLIE },
      select: { slug: true },
    }),
  );
  if (actuel) return { type: "deplace", slug: actuel.slug };
  const profil = await lireAuteur(slug);
  if (profil && profil.isActive) return { type: "auteur", profil };
  if (await estSlugRedirige(prisma, slug)) return { type: "retire" };
  return null;
}
