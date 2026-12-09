/**
 * F2 (lot L4) : collision entre l'adresse d'un hub par type (`team_member_types.hub_slug`) et celle d'une
 * fiche (`/fr/equipe/<slug>`). Double contrôle :
 *  - à la création ou au changement d'adresse d'une FICHE : refus si le slug est l'adresse (actuelle ou
 *    ancienne) d'un hub — `slugEstUnHub`, appelé par `slugLibre` (console et questionnaire) ;
 *  - à la création d'un TYPE ou au changement de son adresse : refus si l'adresse est déjà prise par une
 *    fiche (slug ou ancien slug), un auteur, une adresse retirée, une page technique ou un autre hub —
 *    `motifAdresseHubPrise`.
 * Tolérant : un client de transaction sans le modèle (tests) ou une erreur de lecture = « pas un hub »
 * pour une fiche (la route sert le hub en priorité de toute façon).
 */
import { TEAM_CATEGORY_SLUGS, TEAM_SLUGS_RESERVES } from "@/lib/equipe/donnees";
import { SLUGS_RESERVES } from "@/lib/equipe/regles";
import { estSlugRedirige } from "@/lib/equipe/redirections";
import {
  CLE_ANCIENNES_ADRESSES_HUB,
  anciennesAdressesDepuisValeur,
} from "@/lib/equipe/hubs-type-lecture";

interface LecteurTypes {
  teamMemberType?: {
    findFirst: (a: {
      where: { hubSlug: string; NOT?: { slug: string } };
      select: { slug: true };
    }) => Promise<{ slug: string } | null>;
  };
  siteSetting?: {
    findUnique: (a: {
      where: { key: string };
      select: { value: true };
    }) => Promise<{ value: unknown } | null>;
  };
}

/** Le slug est-il l'adresse d'un hub (actuelle ou ancienne), hors type `exclureType` ? */
export async function slugEstUnHub(
  db: unknown,
  slug: string,
  exclureType?: string,
): Promise<boolean> {
  const d = db as LecteurTypes;
  try {
    const t = await d.teamMemberType?.findFirst({
      where: { hubSlug: slug, ...(exclureType ? { NOT: { slug: exclureType } } : {}) },
      select: { slug: true },
    });
    if (t) return true;
    const l = await d.siteSetting?.findUnique({
      where: { key: CLE_ANCIENNES_ADRESSES_HUB },
      select: { value: true },
    });
    const ancien = anciennesAdressesDepuisValeur(l?.value)[slug];
    return ancien !== undefined && ancien !== exclureType;
  } catch {
    return false;
  }
}

type Db = Parameters<typeof estSlugRedirige>[0] & {
  teamMember: {
    findFirst: (a: {
      where: { OR: Array<{ slug: string } | { previousSlugs: { has: string } }> };
      select: { id: true };
    }) => Promise<{ id: string } | null>;
  };
  authorProfile: {
    findUnique: (a: {
      where: { slug: string };
      select: { id: true };
    }) => Promise<{ id: string } | null>;
  };
};

/**
 * Motif de refus d'une adresse de hub, ou `null` si elle est libre. `typeSlug` : le type qui la demande
 * (ses propres adresses ne sont pas un conflit).
 */
export async function motifAdresseHubPrise(
  db: Db,
  hubSlug: string,
  typeSlug: string,
): Promise<string | null> {
  const s = hubSlug.trim().toLowerCase();
  if (SLUGS_RESERVES.includes(s) || TEAM_SLUGS_RESERVES.includes(s)) {
    return "Adresse réservée à une page du site.";
  }
  // Adresse amorcée ou slug de catégorie : permis à SON type seulement.
  const proprietaire =
    ADRESSES_HUB_AMORCEES[s] ??
    ((TEAM_CATEGORY_SLUGS as readonly string[]).includes(s) ? s : undefined);
  if (proprietaire !== undefined && proprietaire !== typeSlug) {
    return "Adresse réservée à un autre type.";
  }
  const fiche = await db.teamMember.findFirst({
    where: { OR: [{ slug: s }, { previousSlugs: { has: s } }] },
    select: { id: true },
  });
  if (fiche) return "Adresse déjà prise par la page d'une personne.";
  if (await db.authorProfile.findUnique({ where: { slug: s }, select: { id: true } })) {
    return "Adresse déjà prise par une page d'auteur.";
  }
  if (await estSlugRedirige(db, s)) return "Adresse d'une page retirée : elle reste réservée.";
  if (await slugEstUnHub(db, s, typeSlug)) return "Adresse déjà prise par un autre type.";
  return null;
}

/** Adresses posées par l'amorçage (L1) : réservées aux fiches, mais chacune reste permise à SON type. */
export const ADRESSES_HUB_AMORCEES: Readonly<Record<string, string>> = {
  direction: "direction",
  "mise-en-relation": "apporteur",
  developpement: "developpeur",
  "specialistes-ia": "specialiste_ia",
  partenaires: "partenaire",
  autres: "autres",
};
