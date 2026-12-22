/**
 * F2 (lot L4) : lecture des hubs par type pour la route `/fr/equipe/[slug]`, le plan du site, `llms.txt`,
 * le hub `/fr/equipe`, le fil d'Ariane des fiches (`hubDuMembre`) et la purge (hub, fiches du type).
 *
 * Interrupteur `equipe.hubs_par_type` ÉTEINT (défaut) : aucun hub, aucune redirection, aucune ligne de plan :
 * tout appelant retrouve son comportement d'avant. Build (stub.invalid), base absente ou en erreur : même chose.
 * Rien n'importe `server-only` ni `next/*` (testable, lisible par le worker).
 */
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { listPublishedMembers } from "./collaborateurs";
import { membresIndexablesEquipe } from "./hub";
import { composerHubType, hubsIndexables, type HubType } from "./hub-type";
import { lireTypesCollaborateur, type TypeCollaborateur } from "./types-collaborateur";

/**
 * Anciennes adresses de hub (changement forcé d'un `hub_slug` déjà publié), sans migration :
 * `SiteSetting` `{ "adresses": { "<ancienne>": "<slug du type>" } }`. L'ancienne adresse répond 301
 * vers l'adresse ACTUELLE du type (une chaîne de changements ne fait jamais deux sauts).
 */
export const CLE_ANCIENNES_ADRESSES_HUB = "equipe.hubs_par_type.anciennes_adresses";

function estStub(): boolean {
  return process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
}

export async function hubsParTypeAllume(): Promise<boolean> {
  return interrupteurEquipeActif(CLES_EQUIPE.hubsParType);
}

/** Lit la table des anciennes adresses ; tout ce qui n'est pas lisible = aucune. */
export function anciennesAdressesDepuisValeur(value: unknown): Record<string, string> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return {};
  const a = (value as { adresses?: unknown }).adresses;
  if (a === null || typeof a !== "object" || Array.isArray(a)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(a as Record<string, unknown>)) {
    if (typeof v === "string" && v !== "") out[k] = v;
  }
  return out;
}

export async function lireAnciennesAdressesHub(): Promise<Record<string, string>> {
  if (estStub()) return {};
  try {
    const l = await prisma.siteSetting.findUnique({
      where: { key: CLE_ANCIENNES_ADRESSES_HUB },
      select: { value: true },
    });
    return anciennesAdressesDepuisValeur(l?.value);
  } catch {
    return {};
  }
}

export type HubResolu = { type: "hub"; hub: HubType } | { type: "ancien"; vers: string } | null;

/**
 * `slug` est-il l'adresse d'un hub ? Interrupteur éteint → `null` (la route continue comme avant).
 * Hub `absent` (0 fiche indexable) → `null` aussi : la suite de la résolution rend la 404.
 */
export async function resoudreHubType(slug: string): Promise<HubResolu> {
  try {
    if (!(await hubsParTypeAllume())) return null;
    const types = await lireTypesCollaborateur();
    const type = types.find((t) => t.hubSlug !== null && t.hubSlug === slug);
    if (type) {
      // G7 : pas de points ici (ce fichier reste lisible par le worker, sans `next/*`) : la carte du hub
      // vient de la source unique `lireCarteCollaborateurs`, branchée par la route (`avecCarteDuHub`).
      const membres = await listPublishedMembers();
      const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
      const hub = composerHubType(type, membres, [], logoPhoto);
      return hub.etat === "absent" ? null : { type: "hub", hub };
    }
    const anciennes = await lireAnciennesAdressesHub();
    const typeSlug = anciennes[slug];
    if (typeSlug) {
      const actuel = types.find((t) => t.slug === typeSlug);
      if (actuel?.hubSlug && actuel.hubSlug !== slug)
        return { type: "ancien", vers: actuel.hubSlug };
    }
    return null;
  } catch {
    return null;
  }
}

/** Hubs indexables (N ≥ 2) pour le plan du site, `llms.txt` et les liens. Éteint ou erreur : `[]`. */
export async function lireHubsIndexables(): Promise<HubType[]> {
  try {
    if (!(await hubsParTypeAllume())) return [];
    const [types, membres] = await Promise.all([lireTypesCollaborateur(), listPublishedMembers()]);
    const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
    return hubsIndexables(types, membres, logoPhoto);
  } catch {
    return [];
  }
}

/**
 * Hub du type d'une personne, SEULEMENT s'il est indexable (N ≥ 2) : la fiche en tire un niveau de fil
 * d'Ariane et un lien. Interrupteur `equipe.hubs_par_type` éteint, hub `noindex` (N = 1), `absent`, build
 * stub ou erreur : `null` (comportement à 3 niveaux, inchangé).
 */
export async function hubDuMembre(category: string): Promise<HubType | null> {
  try {
    if (!(await hubsParTypeAllume())) return null;
    const types = await lireTypesCollaborateur();
    const type = types.find((t) => t.slug === category);
    if (!type?.hubSlug) return null;
    const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
    const hub = composerHubType(type, await listPublishedMembers(), [], logoPhoto);
    return hub.etat === "indexable" ? hub : null;
  } catch {
    return null;
  }
}

/**
 * Chemins des fiches publiées d'une catégorie (hors `sauf`). Leur fil d'Ariane (niveau 3 vers le hub)
 * dépend de l'état du type : activation, adresse, libellé, interrupteur. Lu quel que soit l'interrupteur.
 * Stub ou erreur : `[]`.
 */
export async function cheminsFichesDeCategorie(
  categorie: string,
  sauf?: string,
): Promise<string[]> {
  if (estStub()) return [];
  try {
    const membres = await listPublishedMembers();
    return membres
      .filter((x) => x.category === categorie && x.slug !== sauf)
      .map((x) => `/fr/equipe/${x.slug}`);
  } catch {
    return [];
  }
}

/** Chemins de toutes les fiches publiées (basculement de l'interrupteur des hubs). Stub ou erreur : `[]`. */
export async function cheminsToutesLesFichesPubliees(): Promise<string[]> {
  if (estStub()) return [];
  try {
    return (await listPublishedMembers()).map((x) => `/fr/equipe/${x.slug}`);
  } catch {
    return [];
  }
}

/**
 * Chemins des AUTRES fiches publiées du même type que `slug`, SEULEMENT si le hub vient de franchir le
 * seuil : interrupteur `equipe.hubs_par_type` allumé ET nombre de fiches indexables du type, après le
 * changement, de 1 ou 2 (0 ↔ 1 ou 1 ↔ 2). Sinon `[]` : une modification de texte ne consomme pas le quota
 * de purge. Ces chemins partent dans un appel SÉPARÉ, après celui de la fiche (les photos d'un retrait
 * ne doivent jamais être écartées par le plafond de purge). Stub, fiche inconnue ou erreur : `[]`.
 */
export async function cheminsFichesDuMemeType(slug: string): Promise<string[]> {
  if (estStub()) return [];
  try {
    if (!(await hubsParTypeAllume())) return [];
    const m = await prisma.teamMember.findFirst({
      where: { OR: [{ slug }, { previousSlugs: { has: slug } }] },
      select: { category: true },
    });
    if (!m) return [];
    const membres = await listPublishedMembers();
    const duType = membres.filter((x) => x.category === m.category);
    const n = membresIndexablesEquipe(duType).length;
    if (n !== 1 && n !== 2) return [];
    return duType.filter((x) => x.slug !== slug).map((x) => `/fr/equipe/${x.slug}`);
  } catch {
    return [];
  }
}

/**
 * Chemins publics du hub d'une catégorie (pour la purge à la publication ou au retrait d'une fiche) :
 * adresse actuelle + anciennes adresses du type. Lu quel que soit l'interrupteur (purger une 404 est sans
 * effet). Erreur : `[]`.
 */
export async function cheminsHubDeCategorie(categorie: string): Promise<string[]> {
  try {
    const types: TypeCollaborateur[] = await lireTypesCollaborateur();
    const t = types.find((x) => x.slug === categorie);
    if (!t?.hubSlug) return [];
    const anciennes = await lireAnciennesAdressesHub();
    const anciens = Object.entries(anciennes)
      .filter(([, v]) => v === categorie)
      .map(([k]) => k);
    return [t.hubSlug, ...anciens].map((s) => `/fr/equipe/${s}`);
  } catch {
    return [];
  }
}

/**
 * Chemins du hub d'une fiche, retrouvée par son adresse actuelle ou ancienne (tout statut : un retrait
 * doit aussi purger le hub). Stub, fiche inconnue ou erreur : `[]`.
 */
export async function cheminsHubDuMembre(slug: string): Promise<string[]> {
  if (estStub()) return [];
  try {
    const m = await prisma.teamMember.findFirst({
      where: { OR: [{ slug }, { previousSlugs: { has: slug } }] },
      select: { category: true },
    });
    return m ? await cheminsHubDeCategorie(m.category) : [];
  } catch {
    return [];
  }
}
