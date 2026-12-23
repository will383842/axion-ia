/**
 * Composition PURE du hub `/fr/equipe` : sections par catégorie, fiches de la carte, entrées du
 * sitemap. Aucune lecture de base ici (les lecteurs sont dans `collaborateurs.ts`) : la page et le
 * sitemap lui passent des lignes déjà lues, ce qui rend le comportement testable sans Prisma.
 *
 * Williams est STATIQUE : toujours présent, en tête de « Direction », même sur la base stub.
 * Prénom seul pour tous les autres, jamais d'e-mail ni de nom de famille.
 */
import { ficheDepuisProvisoire } from "./depuis-provisoire";
import type { FicheProvisoirePublique } from "./provisoire-lecture";
import { FICHES_HUB_STATIQUES } from "@/content/equipe/hub";
import { categoriePublique } from "./depuis-membre-categorie";
import { ficheDepuisMembre, villePublique, type MembrePublic } from "./depuis-membre";
import { categoriesOrdonnees } from "./categories";
import { fichePublique, SLUG_DIRIGEANT_PRINCIPAL } from "./regles";
import type { PointCarteMembre } from "./collaborateurs";
import type { RoleOuvert } from "./role-ouvert";
import type { Categorie, FichePublique } from "./types";

/** Slugs de pages techniques qui ne sont jamais une fiche (jamais au sitemap). */
const SLUGS_TECHNIQUES: ReadonlyArray<string> = ["questionnaire", "retrait", "carte"];

export interface SectionHub {
  categorie: ReturnType<typeof categoriesOrdonnees>[number];
  fiches: FichePublique[];
}

export interface HubEquipe {
  sections: SectionHub[];
  /** Fiches à placer sur la carte (publiées, `afficherSurCarte`, avec un lieu). */
  fichesCarte: FichePublique[];
  /** Personnes de l'`ItemList` JSON-LD : Williams + fiches INDEXABLES seulement. */
  indexables: Array<{ slug: string; estDirigeantPrincipal: boolean }>;
  /** Nombre de collaborateurs affichés (Manon n'est jamais comptée). */
  total: number;
}

function fichesStatiques(): FichePublique[] {
  return FICHES_HUB_STATIQUES.map((f) => fichePublique(f)).filter(
    (f): f is FichePublique => f !== null,
  );
}

/**
 * Points de la carte → fiches publiques (prénom seul). Sans lieu exploitable : écarté.
 * Quand le membre est dans `membres` (déjà lus par la page : aucune requête de plus), la fiche de la carte
 * reprend sa fiche publique COMPLÈTE (photo, accord, ligne de la petite fiche) ; sinon, la fiche minimale.
 */
export function fichesCarteDepuisPoints(
  points: ReadonlyArray<PointCarteMembre>,
  membres: ReadonlyArray<MembrePublic> = [],
  logoPhoto: boolean = false,
  roles: ReadonlyMap<string, RoleOuvert> = new Map(),
): FichePublique[] {
  const avecRole = (fiche: FichePublique, categorieBase: string): FichePublique => {
    const role = roles.get(categorieBase);
    return role ? { ...fiche, roleOuvert: role } : fiche;
  };
  const parSlug = new Map(membres.map((m) => [m.slug, m]));
  const out: FichePublique[] = [];
  for (const p of points) {
    const departement = (p.departmentCode ?? "").trim();
    if (departement === "") continue;
    // Williams n'a jamais de point (sa ligne éventuelle en base est ignorée).
    if (p.slug === SLUG_DIRIGEANT_PRINCIPAL) continue;
    const membre = parSlug.get(p.slug);
    if (membre) {
      const { fiche, contenu } = ficheDepuisMembre(membre, { logoPhoto });
      const complete = fichePublique({ ...fiche, afficherSurCarte: true });
      if (complete && complete.slug === p.slug) {
        // Un collaborateur : jamais l'intitulé libre (libelleRole le remplace).
        const ligne = complete.categorie === "apporteur" ? undefined : contenu.v2?.intitule?.trim();
        out.push(avecRole(ligne ? { ...complete, ligneCarte: ligne } : complete, p.category));
        continue;
      }
    }
    const ville = villePublique(p) ?? "";
    const f = fichePublique({
      slug: p.slug,
      categorie: categoriePublique(p.category),
      prenom: p.firstName,
      estDirigeantPrincipal: false,
      accord: "n",
      fonction: "",
      reponseQui: "",
      afficherSurCarte: true,
      ...(ville ? { ville } : {}),
      departement,
    });
    if (f && f.slug === p.slug) out.push(avecRole(f, p.category));
  }
  return out;
}

export function construireHubEquipe(
  membres: ReadonlyArray<MembrePublic>,
  points: ReadonlyArray<PointCarteMembre>,
  logoPhoto: boolean = false,
  roles: ReadonlyMap<string, RoleOuvert> = new Map(),
  provisoires: ReadonlyArray<FicheProvisoirePublique> = [],
  // Interrupteur « Pages génériques dans Google » : il ne commande que l'ItemList, jamais la liste visible.
  // Allumé par défaut (comme en cas de panne de lecture) : seul le coupe-circuit l'éteint.
  generiquesIndexables: boolean = true,
): HubEquipe {
  const statiques = fichesStatiques();
  const deLaBase: Array<{ fiche: FichePublique; indexable: boolean }> = [];
  const vus = new Set(statiques.map((f) => f.slug));
  for (const m of membres) {
    const { fiche, contenu } = ficheDepuisMembre(m, { logoPhoto });
    const base = fichePublique(fiche);
    if (!base || base.slug !== m.slug || vus.has(base.slug)) continue;
    vus.add(base.slug);
    // Phrase de la carte de personne (hub) : l'intitulé de la fiche, quand elle en a un.
    const ligne = base.categorie === "apporteur" ? undefined : contenu.v2?.intitule?.trim();
    const publique = ligne ? { ...base, ligneCarte: ligne } : base;
    deLaBase.push({ fiche: publique, indexable: true });
  }
  // Pages génériques (contresignés sans « Ma page » validée) : même fiche publique, à la suite des pages complètes.
  for (const p of provisoires) {
    const base = fichePublique(ficheDepuisProvisoire(p).fiche);
    if (!base || base.slug !== p.slug || vus.has(base.slug)) continue;
    vus.add(base.slug);
    deLaBase.push({ fiche: base, indexable: generiquesIndexables });
  }
  const toutes = [...statiques, ...deLaBase.map((d) => d.fiche)];
  const sections = categoriesOrdonnees()
    .map((categorie) => ({
      categorie,
      fiches: toutes.filter((f) => f.categorie === (categorie.id as Categorie)),
    }))
    .filter((s) => s.fiches.length > 0);
  const fichesCarte = fichesCarteDepuisPoints(points, membres, logoPhoto, roles);
  return {
    sections,
    fichesCarte,
    indexables: [
      ...statiques.map((f) => ({ slug: f.slug, estDirigeantPrincipal: f.estDirigeantPrincipal })),
      ...deLaBase
        .filter((d) => d.indexable)
        .map((d) => ({ slug: d.fiche.slug, estDirigeantPrincipal: false })),
    ],
    total: toutes.length,
  };
}

/**
 * Fiches publiées d'apporteur (jamais cachées des moteurs, décision du 13/12/2026) : l'UNIQUE filtre de l'équipe (plan des pages, plan des
 * images, `llms.txt`). Williams et Manon y ont déjà leur entrée.
 */
export function membresIndexablesEquipe(membres: ReadonlyArray<MembrePublic>): MembrePublic[] {
  return membres.filter(
    (m) =>
      m.slug !== SLUG_DIRIGEANT_PRINCIPAL &&
      m.slug !== "manon" &&
      !SLUGS_TECHNIQUES.includes(m.slug) &&
      // Même garde que le hub et la fiche : une fiche dont le slug est réécrit ou refusée y est en 404.
      fichePublique(ficheDepuisMembre(m).fiche)?.slug === m.slug,
  );
}

/** Fiches publiées ET indexables, pour le sitemap. */
export function fichesSitemapEquipe(
  membres: ReadonlyArray<MembrePublic>,
): Array<{ slug: string; lastModified: Date }> {
  // Une adresse = une ligne (jamais deux fois la même URL au plan).
  const vus = new Set<string>();
  return membresIndexablesEquipe(membres)
    .filter((m) => (vus.has(m.slug) ? false : (vus.add(m.slug), true)))
    .map((m) => ({ slug: m.slug, lastModified: m.updatedAt }));
}
