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
import { CLE_ANCIENNES_ADRESSES_HUB, anciennesAdressesDepuisValeur } from "./adresses-hub";
import { estSlugRedirige } from "./redirections";
import { lireFicheProvisoire, type FicheProvisoirePublique } from "./provisoire-lecture";
import { debutFenetreNouvelArrivant, estNouvelArrivant } from "./nouvel-arrivant";
import { STATUTS_PARCOURS_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-regles";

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
 * et date de la contresignature du contrat par Axion-IA.com (le mois et l'année seuls sont publics, cf.
 * `depuis-arrivee.ts`). Tolérant au stub et à la table absente.
 */
export function lireReperesFiche(
  slug: string,
): Promise<{ memberId: string; arriveeLe: Date | null } | null> {
  return ouVide<{ memberId: string; arriveeLe: Date | null } | null>(null, async () => {
    const m = await prisma.teamMember.findFirst({
      where: { slug, ...PUBLIE },
      select: { id: true, apporteurReseauId: true },
    });
    if (!m) return null;
    if (!m.apporteurReseauId) return { memberId: m.id, arriveeLe: null };
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: m.apporteurReseauId },
      select: { signeParSocieteAt: true },
    });
    return { memberId: m.id, arriveeLe: a?.signeParSocieteAt ?? null };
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
  /** Page provisoire seulement : fin des 90 jours (ISO). Relue à chaque lecture du cache, jamais seulement à son remplissage. */
  provisoireJusquau?: string;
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
  /** Page provisoire (avatar, prénom, lieu) : `noindex`, jamais dans le plan du site ni les `llms`. */
  | { type: "provisoire"; fiche: FicheProvisoirePublique }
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
 * actif (Manon) ; (4) adresse qui a déjà été en ligne mais n'est plus servie (`retire` : empreinte d'une page
 * retirée ou effacée, fiche encore en base, page d'auteur désactivée, adresse de hub) ; sinon null : jamais en
 * ligne (404).
 */
export async function resoudreFicheEquipe(slug: string): Promise<FicheEquipeResolue> {
  if (slug === SLUG_DIRIGEANT_PRINCIPAL) return { type: "williams" };
  const membre = await getPublishedMember(slug);
  if (membre) return { type: "membre", membre };
  const provisoire = await lireFicheProvisoire(slug);
  if (provisoire) return { type: "provisoire", fiche: provisoire };
  const actuel = await ouVide<{ slug: string } | null>(null, async () => {
    const publie = await prisma.teamMember.findFirst({
      where: { previousSlugs: { has: slug }, ...PUBLIE },
      select: { slug: true },
    });
    if (publie) return publie;
    // Une page provisoire dont l'adresse a changé (ville retirée, D4) redirige aussi vers l'adresse courante,
    // seulement si cette page est visible (interrupteur allumé, accord en cours, dossier signé, < 90 jours) :
    // sinon la redirection dévoilerait la nouvelle adresse (prénom, lieu) d'une page éteinte ou retirée.
    const provisoireDeplacee = await prisma.teamMember.findFirst({
      where: {
        previousSlugs: { has: slug },
        provisoireEnLigneAt: { not: null },
        status: { in: [...STATUTS_PARCOURS_PROVISOIRE] },
        erasureRequestedAt: null,
      },
      select: { slug: true },
    });
    if (!provisoireDeplacee) return null;
    return (await lireFicheProvisoire(provisoireDeplacee.slug)) ? provisoireDeplacee : null;
  });
  if (actuel) return { type: "deplace", slug: actuel.slug };
  const profil = await lireAuteur(slug);
  if (profil && profil.isActive) return { type: "auteur", profil };
  // Page d'auteur désactivée : rien ne dit si elle a été en ligne, le renvoi 307 est gardé dans le doute.
  if (profil) return { type: "retire" };
  if (await estSlugRedirige(prisma, slug)) return { type: "retire" };
  if (await adresseDejaEnLigne(slug)) return { type: "retire" };
  if (await estAdresseDeHub(slug)) return { type: "retire" };
  return null;
}

/**
 * Adresse, actuelle ou ancienne, d'un hub par type non servi (interrupteur éteint, type désactivé ou sans fiche).
 * La base ne garde pas la trace d'une mise en ligne passée d'un hub : dans le doute, le renvoi 307 est gardé, même
 * pour un hub jamais ouvert. Une panne remonte (jamais changée en 404).
 */
function estAdresseDeHub(slug: string): Promise<boolean> {
  return ouVide<boolean>(false, async () => {
    // Lecture directe : `lireTypesCollaborateur` écarte les types désactivés et avale les pannes.
    const type = await prisma.teamMemberType.findFirst({
      where: { hubSlug: slug },
      select: { slug: true },
    });
    if (type) return true;
    const l = await prisma.siteSetting.findUnique({
      where: { key: CLE_ANCIENNES_ADRESSES_HUB },
      select: { value: true },
    });
    return Object.hasOwn(anciennesAdressesDepuisValeur(l?.value), slug);
  });
}

/**
 * Filet de l'empreinte : la fiche existe encore et son adresse (actuelle ou ancienne) a été en ligne, sans être
 * servie aujourd'hui (page provisoire éteinte, accord retiré, préavis, retrait antérieur à l'empreinte, effacement
 * demandé). Mêmes critères que `aEteEnLigne`. Un brouillon jamais mis en ligne n'y répond pas.
 */
function adresseDejaEnLigne(slug: string): Promise<boolean> {
  return ouVide<boolean>(false, async () => {
    const l = await prisma.teamMember.findFirst({
      where: {
        AND: [
          { OR: [{ slug }, { previousSlugs: { has: slug } }] },
          {
            OR: [
              { publishedAt: { not: null } },
              { provisoireEnLigneAt: { not: null } },
              { provisoireGabarit: { not: null } },
            ],
          },
        ],
      },
      select: { id: true },
    });
    return Boolean(l);
  });
}

/**
 * Dates de contresignature du contrat par Axion-IA.com (`ApporteurReseau.signeParSocieteAt`), par slug de
 * fiche, en deux lectures quel que soit le nombre de fiches (jamais une requête par personne). Un slug
 * sans contresignature est absent de la table : aucune mention « depuis », jamais de date inventée.
 */
export function lireArriveesParSlug(slugs: readonly string[]): Promise<Map<string, Date>> {
  return ouVide<Map<string, Date>>(new Map(), async () => {
    const vide = new Map<string, Date>();
    if (slugs.length === 0) return vide;
    const membres = await prisma.teamMember.findMany({
      where: { slug: { in: [...slugs] }, apporteurReseauId: { not: null } },
      select: { slug: true, apporteurReseauId: true },
    });
    const ids = membres.flatMap((m) => (m.apporteurReseauId ? [m.apporteurReseauId] : []));
    if (ids.length === 0) return vide;
    const accords = await prisma.apporteurReseau.findMany({
      where: { id: { in: ids }, signeParSocieteAt: { not: null } },
      select: { id: true, signeParSocieteAt: true },
    });
    const dateDe = new Map(
      accords.flatMap((a) => (a.signeParSocieteAt ? [[a.id, a.signeParSocieteAt] as const] : [])),
    );
    const sortie = new Map<string, Date>();
    for (const m of membres) {
      const d = m.apporteurReseauId ? dateDe.get(m.apporteurReseauId) : undefined;
      if (d) sortie.set(m.slug, d);
    }
    return sortie;
  });
}

/**
 * Slugs des collaborateurs « nouveaux arrivants » (règle unique : `nouvel-arrivant.ts`), parmi ceux demandés.
 * Contresigné (statut `signe`) depuis moins de 60 jours ; résilié ou effacé : jamais. Deux lectures au plus,
 * quel que soit le nombre de fiches. Seuls des slugs sortent d'ici, jamais une date.
 */
export function lireNouveauxArrivants(
  slugs: readonly string[],
  maintenant: Date = new Date(),
): Promise<Set<string>> {
  return ouVide<Set<string>>(new Set(), async () => {
    const sortie = new Set<string>();
    if (slugs.length === 0) return sortie;
    const membres = await prisma.teamMember.findMany({
      where: {
        slug: { in: [...slugs] },
        apporteurReseauId: { not: null },
        // Fiches publiées ET fiches à page provisoire (public de l'accord « page sur le site »).
        status: { in: ["publie", ...STATUTS_PARCOURS_PROVISOIRE] },
        erasureRequestedAt: null,
      },
      select: { slug: true, apporteurReseauId: true },
    });
    const ids = membres.flatMap((m) => (m.apporteurReseauId ? [m.apporteurReseauId] : []));
    if (ids.length === 0) return sortie;
    const accords = await prisma.apporteurReseau.findMany({
      where: {
        id: { in: ids },
        statut: "signe",
        resilieAt: null,
        effaceLe: null,
        signeParSocieteAt: { gt: debutFenetreNouvelArrivant(maintenant) },
      },
      select: { id: true, signeParSocieteAt: true },
    });
    const recents = new Set(
      accords.filter((a) => estNouvelArrivant(a.signeParSocieteAt, maintenant)).map((a) => a.id),
    );
    for (const m of membres)
      if (m.apporteurReseauId && recents.has(m.apporteurReseauId)) sortie.add(m.slug);
    return sortie;
  });
}
