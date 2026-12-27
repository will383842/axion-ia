/**
 * Ce qui est PUBLIC. Seul point d'entrée de la route, du plan du site et de `llms.txt`.
 * Une configuration incohérente LÈVE (la construction échoue) : on ne publie pas une page douteuse.
 * Fermeture voulue (interrupteur éteint, montants éteints pour les pages 1 et 61) : la page est absente, sans erreur.
 */
import {
  DROIT_VERIFIE,
  FAMILLES_ALLUMEES,
  PAGES_APPORTEURS_ALLUMEES,
  PAGES_OUVERTES,
  type RelectureDroit,
} from "./interrupteurs";
import { chiffresPages } from "./chiffres";
import { NOM_GABARIT, NUMEROS_QUI_EXIGENT_LES_MONTANTS, entreeParSlug } from "./registre";
import { pageSchema, type EntreeRegistre, type Famille, type PageApporteur } from "./types";

/**
 * Rend l'identifiant UNIQUE d'un cas publié (un identifiant et son slug rendent le même), ou `true` si
 * l'identifiant donné est déjà unique. Faux ou `null` : non publié.
 */
export type CasPublie = (identifiant: string) => string | boolean | null;

export interface EtatPublication {
  allumees: boolean;
  familles: Readonly<Record<Famille, boolean>>;
  ouvertes: ReadonlyArray<string>;
  montants: boolean;
  droitVerifie: ReadonlyArray<RelectureDroit>;
  casPublie?: CasPublie;
  lire?: (slug: string) => Promise<PageApporteur | null>;
  /** Par défaut, la présence réelle du fichier du gabarit. */
  gabarit?: (famille: Famille) => Promise<boolean>;
}

export const etatReel = (): EtatPublication => ({
  allumees: PAGES_APPORTEURS_ALLUMEES,
  familles: FAMILLES_ALLUMEES,
  ouvertes: PAGES_OUVERTES,
  montants: chiffresPages().affiches,
  droitVerifie: DROIT_VERIFIE,
});

/**
 * Le contenu d'une page du registre, validé. `null` : pas encore écrit. Contenu présent mais invalide : erreur.
 */
export async function lireContenu(slug: string): Promise<PageApporteur | null> {
  if (!entreeParSlug(slug)) return null;
  let brut: unknown;
  try {
    brut = (await import(`./contenus/${slug}.json`)).default;
  } catch (e) {
    if (/Cannot find|Unknown variable dynamic import|not found/i.test(String(e))) return null;
    throw e;
  }
  const page = pageSchema.parse(brut);
  if (page.slug !== slug) throw new Error(`contenus/${slug}.json porte le sujet « ${page.slug} »`);
  return page;
}

async function casPublieReel(): Promise<CasPublie> {
  const { casPublieParSlug, estPublie } = await import("@/lib/cas-concrets/publication");
  return (x) => casPublieParSlug(x)?.id ?? (estPublie(x) ? x : null);
}

/** Le gabarit de la famille est-il écrit ? Sinon la page n'est ni ouverte ni prévisualisée (404, jamais 500). */
export async function gabaritExiste(famille: Famille): Promise<boolean> {
  try {
    await import(`./gabarits/${NOM_GABARIT[famille]}.tsx`);
    return true;
  } catch (e) {
    if (/Cannot find|Unknown variable dynamic import|not found/i.test(String(e))) return false;
    throw e;
  }
}

/** Ce qui empêche d'OUVRIR une page dont le contenu est par ailleurs écrit (tableau vide : rien). */
export function blocagesOuverture(
  page: PageApporteur,
  entree: EntreeRegistre,
  {
    droitVerifie,
    casPublie,
  }: {
    droitVerifie: ReadonlyArray<RelectureDroit>;
    casPublie: CasPublie;
  },
): string[] {
  const blocages: string[] = [];
  if (!page.publieLe) blocages.push("page sans date de publication (publieLe)");
  if (entree.droit) {
    const d = droitVerifie.find((x) => x.slug === entree.slug);
    if (!d || d.relecteurs[0] === d.relecteurs[1]) {
      blocages.push("page [D] sans relecture par deux relecteurs dans DROIT_VERIFIE");
    }
  }
  if (entree.famille === "metier") {
    const publies = new Set(
      (page.casLies ?? []).flatMap((x) => {
        const id = casPublie(x);
        return id ? [typeof id === "string" ? id : x] : [];
      }),
    );
    if (publies.size < 3) blocages.push("page métier : moins de 3 cas concrets publiés liés");
    if (!page.faitMetier) blocages.push("page métier : aucun fait sourcé propre au métier");
  }
  return blocages;
}

export interface PageOuverte {
  entree: EntreeRegistre;
  page: PageApporteur;
}

export async function pagesOuvertes(etat: EtatPublication = etatReel()): Promise<PageOuverte[]> {
  if (!etat.allumees) return [];
  const sortie: PageOuverte[] = [];
  const defauts: string[] = [];
  for (const slug of new Set(etat.ouvertes)) {
    const entree = entreeParSlug(slug);
    if (!entree) {
      defauts.push(`${slug} : absent du registre`);
      continue;
    }
    if (!etat.familles[entree.famille]) continue;
    if (!etat.montants && NUMEROS_QUI_EXIGENT_LES_MONTANTS.has(entree.numero)) continue;
    const page = await (etat.lire ?? lireContenu)(slug);
    if (!page) {
      defauts.push(`${slug} : aucun contenu`);
      continue;
    }
    const casPublie =
      etat.casPublie ?? (entree.famille === "metier" ? await casPublieReel() : () => false);
    const b = blocagesOuverture(page, entree, { droitVerifie: etat.droitVerifie, casPublie });
    if (b.length > 0) defauts.push(...b.map((x) => `${slug} : ${x}`));
    else if (await (etat.gabarit ?? gabaritExiste)(entree.famille)) sortie.push({ entree, page });
  }
  if (defauts.length > 0) {
    throw new Error(`Pages apporteurs, configuration invalide :\n- ${defauts.join("\n- ")}`);
  }
  return sortie;
}

export async function pageOuverteParSlug(
  slug: string,
  etat: EtatPublication = etatReel(),
): Promise<PageOuverte | null> {
  if (!etat.allumees || !etat.ouvertes.includes(slug)) return null;
  return (await pagesOuvertes(etat)).find((p) => p.entree.slug === slug) ?? null;
}
