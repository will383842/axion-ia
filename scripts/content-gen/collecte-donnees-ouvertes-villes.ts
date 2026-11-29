#!/usr/bin/env tsx
/**
 * Collecte les données ouvertes RÉELLES de chaque commune du dépôt.
 *
 * Aucun fait n'est rédigé par un modèle : le script interroge uniquement des API publiques
 * (geo.api.gouv.fr et recherche-entreprises.api.gouv.fr) et écrit leurs réponses dans un
 * fichier JSON par commune, sous `data/villes-donnees-ouvertes/<slug>.json`. Ces fichiers
 * sont ensuite transformés en blocs sourcés par
 * `src/server/content-gen/villes/donnees-ouvertes.ts`.
 *
 * Contraintes de l'exécution :
 *   · 5 requêtes par seconde au maximum (intervalle minimal de 200 ms) ;
 *   · 3 tentatives par requête, avec attente entre deux tentatives ;
 *   · reprise : une commune dont le fichier existe déjà est ignorée ;
 *   · une commune en erreur n'arrête pas la collecte des suivantes.
 *
 * Usage : `pnpm tsx scripts/content-gen/collecte-donnees-ouvertes-villes.ts`
 *
 * Le code est testé avec un `fetch` simulé (aucun accès réseau dans les tests).
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { VILLES_CORE } from "../../src/content/villes/core";
import type {
  DonneesOuvertesVille,
  SectionActivite,
} from "../../src/server/content-gen/villes/donnees-ouvertes";

/** Intervalle minimal entre deux requêtes : 5 requêtes/s au plus. */
export const INTERVALLE_MIN_MS = 200;

/** Nombre total de tentatives par requête. */
export const TENTATIVES = 3;

/** Attente de base entre deux tentatives (multipliée par le numéro de tentative). */
export const ATTENTE_REPRISE_MS = 500;

/** Sections NAF officielles (A à U) et leurs libellés. */
export const SECTIONS_NAF = [
  { section: "A", libelle: "Agriculture, sylviculture et pêche" },
  { section: "B", libelle: "Industries extractives" },
  { section: "C", libelle: "Fabrication" },
  {
    section: "D",
    libelle: "Production et distribution d'électricité, de gaz, de vapeur et d'air conditionné",
  },
  {
    section: "E",
    libelle: "Production et distribution d'eau, assainissement, gestion des déchets et dépollution",
  },
  { section: "F", libelle: "Construction" },
  { section: "G", libelle: "Commerce, réparation d'automobiles et de motocycles" },
  { section: "H", libelle: "Transports et entreposage" },
  { section: "I", libelle: "Hébergement et restauration" },
  { section: "J", libelle: "Information et communication" },
  { section: "K", libelle: "Activités financières et d'assurance" },
  { section: "L", libelle: "Activités immobilières" },
  { section: "M", libelle: "Activités spécialisées, scientifiques et techniques" },
  { section: "N", libelle: "Activités de services administratifs et de soutien" },
  { section: "O", libelle: "Administration publique" },
  { section: "P", libelle: "Enseignement" },
  { section: "Q", libelle: "Santé humaine et action sociale" },
  { section: "R", libelle: "Arts, spectacles et activités récréatives" },
  { section: "S", libelle: "Autres activités de services" },
  {
    section: "T",
    libelle: "Activités des ménages en tant qu'employeurs et activités indifférenciées des ménages",
  },
  { section: "U", libelle: "Activités extra-territoriales" },
] as const;

export const GEO_BASE = "https://geo.api.gouv.fr/communes";
export const ENTREPRISES_BASE = "https://recherche-entreprises.api.gouv.fr/search";

/** Réponse HTTP minimale, pour pouvoir injecter un `fetch` simulé dans les tests. */
export interface ReponseHttp {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

export type FetchHttp = (url: string) => Promise<ReponseHttp>;
export type Attente = (ms: number) => Promise<void>;
export type Journal = (message: string) => void;

export interface CommuneACollecter {
  readonly slug: string;
  readonly nom: string;
  /** Code INSEE déjà connu dans `src/content/villes` ; résolu par le nom s'il manque. */
  readonly codeInsee?: string | undefined;
}

export interface DependancesCollecte {
  readonly fetch: FetchHttp;
  readonly attendre: Attente;
  /** Espacement des requêtes, partagé par TOUTE la collecte (pas par commune). */
  readonly limiteur: () => Promise<void>;
  readonly maintenant: () => Date;
  readonly journal?: Journal | undefined;
}

export interface EcritureCollecte {
  readonly existe: (slug: string) => boolean;
  readonly ecrire: (slug: string, donnees: DonneesOuvertesVille) => void;
}

export interface BilanCollecte {
  readonly collectees: number;
  readonly ignorees: number;
  readonly enEchec: number;
}

export function urlGeo(codeInsee: string): string {
  return `${GEO_BASE}/${encodeURIComponent(codeInsee)}?fields=nom,code,population,epci,departement,region`;
}

export function urlEntreprises(codeInsee: string): string {
  return `${ENTREPRISES_BASE}?code_commune=${encodeURIComponent(codeInsee)}&etat_administratif=A&per_page=1`;
}

export function urlSection(codeInsee: string, section: string): string {
  return `${urlEntreprises(codeInsee)}&section_activite_principale=${encodeURIComponent(section)}`;
}

/** Même requête que `urlCreations`, sans le filtre de date (sert à vérifier qu'il s'applique). */
export function urlCreationsSansFiltre(codeInsee: string): string {
  return `${ENTREPRISES_BASE}?code_commune=${encodeURIComponent(codeInsee)}&per_page=1`;
}

export function urlCreations(codeInsee: string, depuis: Date): string {
  return `${urlCreationsSansFiltre(codeInsee)}&date_creation_min=${dateIso(depuis)}`;
}

function dateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Même jour, un an plus tôt (les 12 derniers mois), calculé en UTC et sans déborder sur
 * le mois suivant : le 29 février d'une année bissextile devient le 28 février.
 */
export function ilYA12Mois(depuis: Date): Date {
  const date = new Date(depuis.getTime());
  const jour = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCFullYear(date.getUTCFullYear() - 1);
  const dernierJourDuMois = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(jour, dernierJourDuMois));
  return date;
}

/**
 * Limiteur séquentiel : après la première requête, chaque requête suivante attend
 * `intervalleMs`. Il est paresseux (n'attend pas avant la première requête) et ne
 * dépend pas d'une horloge murale, ce qui le rend déterministe en test.
 */
export function creerLimiteur(
  attendre: Attente,
  intervalleMs: number = INTERVALLE_MIN_MS,
): () => Promise<void> {
  let dejaAppele = false;
  return async () => {
    if (dejaAppele) await attendre(intervalleMs);
    dejaAppele = true;
  };
}

function objet(valeur: unknown): Record<string, unknown> | undefined {
  return typeof valeur === "object" && valeur !== null
    ? (valeur as Record<string, unknown>)
    : undefined;
}

function chaine(valeur: unknown): string | undefined {
  if (typeof valeur !== "string") return undefined;
  const texte = valeur.trim();
  return texte.length > 0 ? texte : undefined;
}

function nombre(valeur: unknown): number | undefined {
  return typeof valeur === "number" && Number.isFinite(valeur) ? valeur : undefined;
}

/** Nom d'un objet geo.api.gouv.fr (`epci`, `departement`, `region`). */
function nomDe(valeur: unknown): string | undefined {
  if (Array.isArray(valeur)) return nomDe(valeur[0]);
  const o = objet(valeur);
  return o ? chaine(o.nom) : undefined;
}

/**
 * Appelle une URL avec au plus `TENTATIVES` tentatives. Une erreur 4xx (hors 429) est
 * définitive : on ne réessaie pas un paramètre refusé. Renvoie `undefined` en échec.
 */
export async function recupererJson(
  url: string,
  deps: Pick<DependancesCollecte, "fetch" | "attendre" | "limiteur" | "journal">,
): Promise<unknown | undefined> {
  for (let tentative = 1; tentative <= TENTATIVES; tentative += 1) {
    await deps.limiteur();
    try {
      const reponse = await deps.fetch(url);
      if (reponse.ok) return await reponse.json();
      deps.journal?.(`HTTP ${reponse.status} sur ${url} (tentative ${tentative}/${TENTATIVES})`);
      if (reponse.status >= 400 && reponse.status < 500 && reponse.status !== 429) {
        return undefined;
      }
    } catch (erreur) {
      deps.journal?.(
        `Échec réseau sur ${url} (tentative ${tentative}/${TENTATIVES}) : ${String(erreur)}`,
      );
    }
    if (tentative < TENTATIVES) {
      await deps.attendre(ATTENTE_REPRISE_MS * tentative);
    }
  }
  return undefined;
}

/**
 * Compte les entreprises créées sur les 12 derniers mois, UNIQUEMENT si l'API applique
 * réellement `date_creation_min`. On compare avec la même requête sans le filtre : une
 * réponse en erreur, ou un total identique (paramètre ignoré), renvoie `undefined` — on
 * ne publie jamais un total non filtré présenté comme des créations sur 12 mois.
 */
async function compterCreations12Mois(
  codeInsee: string,
  date: Date,
  deps: Pick<DependancesCollecte, "fetch" | "attendre" | "limiteur" | "journal">,
): Promise<number | undefined> {
  const sansFiltre = objet(await recupererJson(urlCreationsSansFiltre(codeInsee), deps));
  const totalSansFiltre = sansFiltre ? nombre(sansFiltre.total_results) : undefined;
  if (totalSansFiltre === undefined) {
    deps.journal?.(`[${codeInsee}] total sans filtre de date indisponible`);
    return undefined;
  }

  const avecFiltre = objet(await recupererJson(urlCreations(codeInsee, ilYA12Mois(date)), deps));
  const totalFiltre = avecFiltre ? nombre(avecFiltre.total_results) : undefined;
  if (totalFiltre === undefined) {
    deps.journal?.(`[${codeInsee}] créations 12 mois indisponibles`);
    return undefined;
  }
  if (totalFiltre === totalSansFiltre) {
    deps.journal?.(
      `[${codeInsee}] date_creation_min semble ignoré (total identique), créations non produites`,
    );
    return undefined;
  }
  return totalFiltre;
}

/** Résout un code INSEE par nom quand `src/content/villes` n'en fournit pas. */
export async function resoudreCodeInsee(
  nom: string,
  deps: Pick<DependancesCollecte, "fetch" | "attendre" | "limiteur" | "journal">,
): Promise<string | undefined> {
  const url = `${GEO_BASE}?nom=${encodeURIComponent(nom)}&fields=nom,code`;
  const reponse = await recupererJson(url, deps);
  if (!Array.isArray(reponse)) return undefined;
  return chaine(objet(reponse[0])?.code);
}

/**
 * Collecte une commune. Renvoie `undefined` si une donnée indispensable manque : on
 * n'écrit jamais un fichier avec un chiffre inventé ou une valeur par défaut.
 */
export async function collecterCommune(
  commune: CommuneACollecter,
  deps: DependancesCollecte,
): Promise<DonneesOuvertesVille | undefined> {
  const codeConnu = chaine(commune.codeInsee);
  const codeInsee = codeConnu ?? (await resoudreCodeInsee(commune.nom, deps));
  if (!codeInsee) {
    deps.journal?.(`[${commune.slug}] code INSEE introuvable`);
    return undefined;
  }

  const geo = objet(await recupererJson(urlGeo(codeInsee), deps));
  const population = geo ? nombre(geo.population) : undefined;
  if (!geo || population === undefined) {
    deps.journal?.(`[${commune.slug}] réponse geo.api.gouv.fr inexploitable`);
    return undefined;
  }

  const departementGeo = objet(geo.departement);
  const regionGeo = objet(geo.region);
  const departement = nomDe(geo.departement) ?? chaine(departementGeo?.code) ?? "";
  const region = nomDe(geo.region) ?? chaine(regionGeo?.code) ?? "";
  const epci = nomDe(geo.epci) ?? "";

  const total = objet(await recupererJson(urlEntreprises(codeInsee), deps));
  const etablissementsActifs = total ? nombre(total.total_results) : undefined;
  if (etablissementsActifs === undefined) {
    deps.journal?.(`[${commune.slug}] total d'établissements actifs indisponible`);
    return undefined;
  }

  const parSection: SectionActivite[] = [];
  for (const { section, libelle } of SECTIONS_NAF) {
    const reponse = objet(await recupererJson(urlSection(codeInsee, section), deps));
    const etablissements = reponse ? nombre(reponse.total_results) : undefined;
    if (etablissements === undefined) {
      deps.journal?.(`[${commune.slug}] section ${section} indisponible`);
      continue;
    }
    parSection.push({ section, libelle, etablissements });
  }
  parSection.sort(
    (a, b) => b.etablissements - a.etablissements || a.section.localeCompare(b.section),
  );

  const date = deps.maintenant();
  const creations12Mois = await compterCreations12Mois(codeInsee, date, deps);

  return {
    slug: commune.slug,
    codeInsee,
    collecteLe: date.toISOString(),
    population,
    epci,
    departement,
    region,
    etablissementsActifs,
    parSection,
    ...(creations12Mois !== undefined ? { creations12Mois } : {}),
    sources: {
      geo: urlGeo(codeInsee),
      entreprises: urlEntreprises(codeInsee),
    },
  };
}

/**
 * Collecte les communes dans l'ordre reçu, en sautant celles déjà écrites. Une erreur
 * (réseau, donnée manquante) est comptée puis la boucle continue avec la suivante.
 */
export async function collecterToutesCommunes(
  communes: ReadonlyArray<CommuneACollecter>,
  deps: DependancesCollecte,
  ecriture: EcritureCollecte,
): Promise<BilanCollecte> {
  let collectees = 0;
  let ignorees = 0;
  let enEchec = 0;

  for (const commune of communes) {
    if (ecriture.existe(commune.slug)) {
      ignorees += 1;
      deps.journal?.(`[${commune.slug}] déjà collectée, ignorée`);
      continue;
    }
    try {
      const donnees = await collecterCommune(commune, deps);
      if (!donnees) {
        enEchec += 1;
        continue;
      }
      ecriture.ecrire(commune.slug, donnees);
      collectees += 1;
    } catch (erreur) {
      enEchec += 1;
      deps.journal?.(`[${commune.slug}] erreur inattendue : ${String(erreur)}`);
    }
  }

  return { collectees, ignorees, enEchec };
}

async function principal(): Promise<void> {
  const dossier = join(process.cwd(), "data", "villes-donnees-ouvertes");
  mkdirSync(dossier, { recursive: true });

  const attendre: Attente = (ms) => new Promise((resoudre) => setTimeout(resoudre, ms));
  const deps: DependancesCollecte = {
    fetch: (url) => fetch(url),
    attendre,
    limiteur: creerLimiteur(attendre),
    maintenant: () => new Date(),
    journal: (message) => console.log(message),
  };
  const ecriture: EcritureCollecte = {
    existe: (slug) => existsSync(join(dossier, `${slug}.json`)),
    ecrire: (slug, donnees) => {
      writeFileSync(join(dossier, `${slug}.json`), `${JSON.stringify(donnees, null, 2)}\n`, "utf8");
    },
  };

  const communes: CommuneACollecter[] = VILLES_CORE.map((ville) => ({
    slug: ville.slug,
    nom: ville.nameFr,
    codeInsee: ville.inseeCode,
  }));

  const bilan = await collecterToutesCommunes(communes, deps, ecriture);
  console.log(
    `Collecte terminée : ${bilan.collectees} écrite(s), ${bilan.ignorees} déjà présente(s), ${bilan.enEchec} en échec.`,
  );
}

const cheminExecute = process.argv[1];
const estExecuteDirectement =
  cheminExecute !== undefined && import.meta.url === pathToFileURL(cheminExecute).href;

if (estExecuteDirectement) {
  principal().catch((erreur: unknown) => {
    console.error("[collecte-donnees-ouvertes-villes] échec de la collecte :", erreur);
    process.exitCode = 1;
  });
}
