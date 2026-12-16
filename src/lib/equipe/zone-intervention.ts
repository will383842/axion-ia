/**
 * Zone d'intervention d'un apporteur (G9, décision de Will du 13/12/2026) : TOUTE sa région, ses
 * départements et les grandes villes de cette région, pas seulement sa ville. Module PUR : aucun accès
 * base, aucun React. Données publiques (INSEE) ; jamais la rue ; aucune ville ni aucun département
 * inventé hors région.
 */
import { REGIONS } from "@/content/regions";
import {
  getRegionByDepartement,
  getVillesCoreByRegion,
  isVilleIndexable,
} from "@/content/villes/core";

import { nomDepartement } from "./departements";
import { slugifier } from "./regles";

/** Nombre de grandes villes d'une région (préfecture comprise) : 6 à 10. */
export const NOMBRE_GRANDES_VILLES = 8;

export interface VilleDeZone {
  nom: string;
  /** Slug de la page ville quand la ville est connue de l'annuaire, sinon `null`. */
  slug: string | null;
  /** Vrai si la page `/implantations/<région>/<ville>` existe (ville indexée) : un lien est alors permis. */
  page: boolean;
}

export interface DepartementDeZone {
  code: string;
  /** Avec article : « la Loire-Atlantique ». */
  nom: string;
}

export interface ZoneInterventionResultat {
  regionSlug: string;
  regionNom: string;
  departements: DepartementDeZone[];
  /** La ville propre de l'apporteur en premier si elle est affichée, puis les grandes villes. Sans doublon. */
  villes: VilleDeZone[];
}

/**
 * Grandes villes des départements d'outre-mer : l'annuaire des communes ne couvre que la métropole.
 * Noms seuls (aucune page ville) ; préfecture en tête.
 */
const GRANDES_VILLES_OUTRE_MER: Readonly<Record<string, ReadonlyArray<string>>> = {
  guadeloupe: [
    "Basse-Terre",
    "Pointe-à-Pitre",
    "Les Abymes",
    "Baie-Mahault",
    "Le Gosier",
    "Petit-Bourg",
    "Sainte-Anne",
    "Le Moule",
  ],
  martinique: [
    "Fort-de-France",
    "Le Lamentin",
    "Schœlcher",
    "Le Robert",
    "Sainte-Marie",
    "Le François",
    "Ducos",
    "La Trinité",
  ],
  guyane: [
    "Cayenne",
    "Saint-Laurent-du-Maroni",
    "Matoury",
    "Kourou",
    "Rémire-Montjoly",
    "Macouria",
  ],
  "la-reunion": [
    "Saint-Denis",
    "Saint-Paul",
    "Saint-Pierre",
    "Le Tampon",
    "Saint-André",
    "Saint-Louis",
    "Saint-Benoît",
    "Le Port",
  ],
  mayotte: ["Mamoudzou", "Koungou", "Dembéni", "Dzaoudzi", "Bandraboua", "Chiconi"],
};

/**
 * Villes jamais proposées comme « grande ville » d'une région (règle éditoriale de Will : « Grenoble » ne
 * s'affiche que comme ville propre de la personne). Elle reste un choix de ville valide pour son apporteur.
 */
const VILLES_NON_AFFICHEES: ReadonlySet<string> = new Set(["grenoble"]);

function codeNormal(brut: string | null | undefined): string {
  const c = (brut ?? "").trim().toUpperCase();
  return /^\d$/.test(c) ? `0${c}` : c;
}

/** Région d'un slug, d'un nom ou d'un code de département ; `undefined` si rien ne la détermine (jamais devinée). */
function trouverRegion(
  region: string | null | undefined,
  departement: string | null | undefined,
): (typeof REGIONS)[number] | undefined {
  const r = (region ?? "").trim();
  if (r !== "") {
    const cle = slugifier(r);
    const trouvee = REGIONS.find((x) => x.slug === cle || slugifier(x.nameFr) === cle);
    if (trouvee) return trouvee;
  }
  const code = codeNormal(departement);
  return code ? getRegionByDepartement(code) : undefined;
}

/**
 * Les grandes villes d'une région : la préfecture, puis les plus peuplées, 8 au total (population
 * décroissante, puis nom : ordre stable). Région inconnue : liste vide.
 */
export function grandesVillesDeRegion(regionSlug: string): VilleDeZone[] {
  const region = REGIONS.find((r) => r.slug === regionSlug);
  if (!region) return [];
  const outreMer = GRANDES_VILLES_OUTRE_MER[regionSlug];
  if (outreMer) return outreMer.map((nom) => ({ nom, slug: null, page: false }));
  const villes = getVillesCoreByRegion(regionSlug)
    .filter((v) => !VILLES_NON_AFFICHEES.has(v.slug))
    .sort((a, b) => b.population - a.population || a.slug.localeCompare(b.slug));
  const prefecture = villes.find((v) => slugifier(v.nameFr) === slugifier(region.prefecture));
  const choisies = prefecture ? [prefecture] : [];
  for (const v of villes) {
    if (choisies.length >= NOMBRE_GRANDES_VILLES) break;
    if (!choisies.includes(v)) choisies.push(v);
  }
  return choisies
    .sort((a, b) => b.population - a.population || a.slug.localeCompare(b.slug))
    .map((v) => ({ nom: v.nameFr, slug: v.slug, page: isVilleIndexable(v.slug) }));
}

/** Les départements d'une région, dans l'ordre de la source. Région inconnue : liste vide. */
export function departementsDeRegion(regionSlug: string): DepartementDeZone[] {
  const region = REGIONS.find((r) => r.slug === regionSlug);
  if (!region) return [];
  return region.departements.flatMap((code) => {
    const nom = nomDepartement(code);
    return nom ? [{ code, nom }] : [];
  });
}

/** Le slug d'une grande ville de la région ; `null` si elle n'en fait pas partie. */
export function estGrandeVilleDeRegion(regionSlug: string, citySlug: string): boolean {
  return grandesVillesDeRegion(regionSlug).some((v) => v.slug === citySlug);
}

/**
 * Zone d'intervention d'un apporteur : sa région entière, ses départements et ses grandes villes.
 * `afficherVille` faux (ou ville absente) : sa ville personnelle n'apparaît pas, la région et les
 * grandes villes restent. Région introuvable : `null`.
 */
export function zoneIntervention(entree: {
  region?: string | null | undefined;
  departement?: string | null | undefined;
  ville?: string | null | undefined;
  afficherVille?: boolean | undefined;
}): ZoneInterventionResultat | null {
  const region = trouverRegion(entree.region, entree.departement);
  if (!region) return null;
  const grandes = grandesVillesDeRegion(region.slug);
  const propre = entree.afficherVille ? (entree.ville ?? "").trim() : "";
  let villes = grandes;
  if (propre !== "") {
    const cle = slugifier(propre);
    const connue = grandes.find((v) => slugifier(v.nom) === cle);
    const tete: VilleDeZone = connue ?? {
      nom: propre,
      slug: null,
      page: false,
    };
    villes = [tete, ...grandes.filter((v) => v !== connue)];
  }
  return {
    regionSlug: region.slug,
    regionNom: region.nameFr,
    departements: departementsDeRegion(region.slug),
    villes,
  };
}

/** Noms des villes d'une zone, `max` au plus (la ville propre en tête quand elle est affichée). */
export function nomsDesVilles(z: ZoneInterventionResultat, max = z.villes.length): string[] {
  return z.villes.slice(0, max).map((v) => v.nom);
}

/**
 * « Intervient dans toute la région Pays de la Loire : Nantes, Angers, Le Mans. » Sujet par défaut
 * « Intervient » ; passer le prénom pour « Camille intervient dans toute la région … ».
 */
export function phraseZone(
  z: ZoneInterventionResultat,
  options: { sujet?: string; max?: number } = {},
): string {
  const verbe = options.sujet ? `${options.sujet} intervient` : "Intervient";
  const noms = nomsDesVilles(z, options.max);
  const debut = `${verbe} dans toute la région ${z.regionNom}`;
  return noms.length > 0 ? `${debut} : ${noms.join(", ")}.` : `${debut}.`;
}
