// Types de collaborateur (lot L1 du plan F1·F2·F3) : lecture de `team_member_types`.
//
// Un type = une valeur de `TeamMember.category` + l'adresse de son hub `/fr/equipe/<hub_slug>`.
// Sûreté : build (stub.invalid), base absente ou en erreur, table vide = REPLI sur les 6 catégories de
// `TEAM_CATEGORIES`, sans hub. Cache de 60 s ; une erreur n'est jamais gardée en cache.
// Rien n'importe `server-only` ni `next/*` : lisible par l'app comme par le worker.

import { z } from "zod";

import { prisma } from "@/lib/prisma";

import { TEAM_CATEGORIES } from "./donnees/categories";

/** Jetons de la charte permis pour la couleur d'un type (liste fermée ; jamais une valeur hex). */
export const JETONS_TYPE = ["terracotta", "ochre", "sage", "plum", "mocha"] as const;
export type JetonType = (typeof JETONS_TYPE)[number];

/** Formes permises pour le point de carte (la forme porte l'information, la couleur la redouble). */
export const FORMES_TYPE = ["rond", "carre", "triangle", "losange", "hexagone"] as const;
export type FormeType = (typeof FORMES_TYPE)[number];

/** Q/R d'un hub : 4 au plus (le plan, § 1). */
export const FAQ_HUB_MAX = 4;

export const faqHubSchema = z
  .array(
    z
      .object({
        question: z.string().trim().min(1).max(200),
        reponse: z.string().trim().min(1).max(600),
      })
      .strict(),
  )
  .max(FAQ_HUB_MAX);

export type FaqHub = z.infer<typeof faqHubSchema>;

export interface TypeCollaborateur {
  /** = `TeamMember.category`. */
  slug: string;
  /** Adresse du hub (`/fr/equipe/<hubSlug>`) ; `null` = pas de hub (repli). */
  hubSlug: string | null;
  libelleInterne: string;
  libellePublic: string;
  titreHub: string;
  phraseHub: string;
  faq: FaqHub;
  jetonCouleur: JetonType;
  forme: FormeType;
  ordre: number;
  actif: boolean;
}

const JETON_SUR: JetonType = "mocha";
const FORME_SURE: FormeType = "rond";
const TTL_MS = 60 * 1000;

const JETON_REPLI: Record<string, { jeton: JetonType; forme: FormeType }> = {
  direction: { jeton: "terracotta", forme: "rond" },
  apporteur: { jeton: "ochre", forme: "losange" },
  developpeur: { jeton: "sage", forme: "triangle" },
  specialiste_ia: { jeton: "plum", forme: "carre" },
  partenaire: { jeton: "mocha", forme: "hexagone" },
  autres: { jeton: "mocha", forme: "rond" },
};

/** Repli : les 6 catégories de `TEAM_CATEGORIES`, sans hub ni Q/R. */
export function typesDeRepli(): TypeCollaborateur[] {
  return TEAM_CATEGORIES.map((c) => ({
    slug: c.slug,
    hubSlug: null,
    libelleInterne: c.singulier,
    libellePublic: c.pluriel,
    titreHub: c.pluriel,
    phraseHub: "",
    faq: [],
    jetonCouleur: JETON_REPLI[c.slug]?.jeton ?? JETON_SUR,
    forme: JETON_REPLI[c.slug]?.forme ?? FORME_SURE,
    ordre: c.ordre,
    actif: true,
  }));
}

let cache: { at: number; types: TypeCollaborateur[] } | null = null;

/** Vide le cache mémoire du processus (écriture en console, tests). */
export function viderCacheTypesCollaborateur(): void {
  cache = null;
}

function isStubBuild(): boolean {
  return process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
}

function dans<T extends string>(liste: readonly T[], v: unknown, sure: T): T {
  return typeof v === "string" && (liste as readonly string[]).includes(v) ? (v as T) : sure;
}

function faqLisible(v: unknown): FaqHub {
  const direct = faqHubSchema.safeParse(v);
  if (direct.success) return direct.data;
  // Plus de 4 Q/R : on garde les 4 premières (le hub n'en montre pas plus), sans rien inventer.
  if (Array.isArray(v) && v.length > FAQ_HUB_MAX) {
    const tete = faqHubSchema.safeParse(v.slice(0, FAQ_HUB_MAX));
    if (tete.success) return tete.data;
  }
  return [];
}

export interface LigneType {
  slug: string;
  hubSlug: string;
  libelleInterne: string;
  libellePublic: string;
  titreHub: string;
  phraseHub: string;
  faq: unknown;
  jetonCouleur: string;
  forme: string;
  ordre: number;
  actif: boolean;
}

export function depuisLigne(l: LigneType): TypeCollaborateur {
  return {
    slug: l.slug,
    hubSlug: l.hubSlug,
    libelleInterne: l.libelleInterne,
    libellePublic: l.libellePublic,
    titreHub: l.titreHub,
    phraseHub: l.phraseHub,
    faq: faqLisible(l.faq),
    jetonCouleur: dans(JETONS_TYPE, l.jetonCouleur, JETON_SUR),
    forme: dans(FORMES_TYPE, l.forme, FORME_SURE),
    ordre: l.ordre,
    actif: l.actif,
  };
}

/**
 * Types actifs, triés par `ordre`. Jamais d'exception : build, erreur ou table vide = repli.
 * Tant que `equipe.hubs_par_type` est éteint, aucun appelant n'en tire un hub.
 */
export async function lireTypesCollaborateur(): Promise<TypeCollaborateur[]> {
  if (isStubBuild()) return typesDeRepli();
  const maintenant = Date.now();
  if (cache && maintenant - cache.at < TTL_MS) return cache.types;
  try {
    const lignes = (await prisma.teamMemberType.findMany({
      orderBy: [{ ordre: "asc" }, { slug: "asc" }],
    })) as LigneType[];
    if (lignes.length === 0) return typesDeRepli();
    const types = lignes
      .map(depuisLigne)
      .filter((t) => t.actif)
      .sort((a, b) => a.ordre - b.ordre || a.slug.localeCompare(b.slug));
    cache = { at: maintenant, types };
    return types;
  } catch {
    return typesDeRepli();
  }
}

/** Type actif dont le hub est à cette adresse, sinon `null`. */
export async function typeParHubSlug(hubSlug: string): Promise<TypeCollaborateur | null> {
  const types = await lireTypesCollaborateur();
  return types.find((t) => t.hubSlug !== null && t.hubSlug === hubSlug) ?? null;
}
