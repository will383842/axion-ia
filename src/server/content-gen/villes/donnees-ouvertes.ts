/**
 * Données ouvertes réelles par commune → blocs de faits sourcés pour la porte de qualité.
 *
 * Module PUR : aucun appel réseau, aucune lecture de fichier. Il met en forme des données
 * DÉJÀ collectées (voir `scripts/content-gen/collecte-donnees-ouvertes-villes.ts`).
 *
 * Règle zéro invention : chaque chiffre affiché vient des données reçues, sans valeur par
 * défaut ni arrondi présenté comme une mesure. Quand une donnée manque, le bloc correspondant
 * n'est pas produit — la porte refusera alors la page, ce qui est le comportement voulu.
 */

import type { BlocFait } from "./porte-qualite-ville";

export interface SectionActivite {
  /** Lettre de section NAF (A à U). */
  readonly section: string;
  /** Libellé officiel de la section. */
  readonly libelle: string;
  readonly etablissements: number;
}

export interface SourcesDonneesOuvertes {
  /** URL exacte appelée sur geo.api.gouv.fr. */
  readonly geo: string;
  /** URL exacte appelée sur recherche-entreprises.api.gouv.fr. */
  readonly entreprises: string;
}

export interface DonneesOuvertesVille {
  readonly slug: string;
  readonly codeInsee: string;
  /** Date ISO de la collecte. */
  readonly collecteLe: string;
  readonly population: number;
  /** Nom de l'EPCI, vide si la commune n'en a pas. */
  readonly epci: string;
  readonly departement: string;
  readonly region: string;
  readonly etablissementsActifs: number;
  readonly parSection: ReadonlyArray<SectionActivite>;
  readonly creations12Mois?: number;
  readonly sources: SourcesDonneesOuvertes;
}

/** Joint des éléments en français : « a », « a et b », « a, b et c ». */
function joindreFr(elements: ReadonlyArray<string>): string {
  if (elements.length === 0) return "";
  if (elements.length === 1) return elements[0]!;
  const dernier = elements[elements.length - 1]!;
  return `${elements.slice(0, -1).join(", ")} et ${dernier}`;
}

/** Pourcentage dérivé EXCLUSIVEMENT des deux nombres fournis. */
function pourcent(part: number, total: number): string {
  if (total <= 0) return "0,0";
  return ((part / total) * 100).toFixed(1).replace(".", ",");
}

/** Sections non vides, triées par effectif décroissant puis lettre (ordre déterministe). */
function sectionsRenseignees(donnees: DonneesOuvertesVille): ReadonlyArray<SectionActivite> {
  return [...donnees.parSection]
    .filter((s) => Number.isFinite(s.etablissements) && s.etablissements > 0)
    .sort((a, b) => b.etablissements - a.etablissements || a.section.localeCompare(b.section));
}

function blocPopulation(donnees: DonneesOuvertesVille): BlocFait {
  const epci = donnees.epci.trim();
  const departement = donnees.departement.trim();
  const region = donnees.region.trim();
  const phrases = [
    `La commune (code INSEE ${donnees.codeInsee.trim()}) compte ${donnees.population} habitants.`,
  ];
  if (epci.length > 0) phrases.push(`Elle est membre de l'EPCI ${epci}.`);
  if (departement.length > 0 && region.length > 0) {
    phrases.push(`Elle se situe dans le département ${departement}, en région ${region}.`);
  } else if (departement.length > 0) {
    phrases.push(`Elle se situe dans le département ${departement}.`);
  } else if (region.length > 0) {
    phrases.push(`Elle se situe en région ${region}.`);
  }
  return {
    id: "population-epci",
    texte: phrases.join(" "),
    source: donnees.sources.geo,
  };
}

function blocEtablissementsActifs(
  donnees: DonneesOuvertesVille,
  sections: ReadonlyArray<SectionActivite>,
): BlocFait | undefined {
  if (
    !Number.isFinite(donnees.etablissementsActifs) ||
    donnees.etablissementsActifs <= 0 ||
    sections.length === 0
  ) {
    return undefined;
  }
  const troisPremieres = sections.slice(0, 3);
  const part = troisPremieres.reduce((total, s) => total + s.etablissements, 0);
  const liste = troisPremieres.map((s) => `${s.libelle} (${s.etablissements} établissements)`);
  const intro =
    troisPremieres.length === 1
      ? "la section la plus représentée est"
      : "les sections les plus représentées sont";
  return {
    id: "etablissements-actifs",
    texte:
      `Sur ${donnees.etablissementsActifs} établissements actifs recensés, ` +
      `${intro} ${joindreFr(liste)}, soit ` +
      `${pourcent(part, donnees.etablissementsActifs)} % du total.`,
    source: donnees.sources.entreprises,
  };
}

function blocSecteursParSection(
  sections: ReadonlyArray<SectionActivite>,
  source: string,
): BlocFait | undefined {
  if (sections.length === 0) return undefined;
  const cinqPremieres = sections.slice(0, 5);
  const intro =
    cinqPremieres.length === 1
      ? "La section d'activité la plus représentée est"
      : "Les sections d'activité les plus représentées sont";
  const liste = cinqPremieres.map((s) => `${s.libelle} (${s.etablissements} établissements)`);
  return {
    id: "secteurs-par-section",
    texte: `${intro} ${joindreFr(liste)}.`,
    source,
  };
}

/**
 * Transforme les données ouvertes d'une commune en blocs de faits sourcés.
 * `undefined` (commune pas encore collectée) donne une liste vide : aucun bloc inventé.
 */
export function blocsDepuisDonneesOuvertes(donnees: DonneesOuvertesVille | undefined): BlocFait[] {
  if (!donnees) return [];
  const blocs: BlocFait[] = [blocPopulation(donnees)];
  const sections = sectionsRenseignees(donnees);
  const etablissements = blocEtablissementsActifs(donnees, sections);
  if (etablissements) blocs.push(etablissements);
  const secteurs = blocSecteursParSection(sections, donnees.sources.entreprises);
  if (secteurs) blocs.push(secteurs);
  return blocs;
}
