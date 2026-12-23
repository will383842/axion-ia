/**
 * Verdict de la porte de qualité pour TOUTES les villes du dépôt (lecture seule).
 * Importe le barrel des villes (lourd) : réservé aux scripts et aux tests, jamais au runtime
 * (le runtime lit la liste générée `src/generated/villes-publiables.ts`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { VILLES } from "@/content/villes";
import { EXEMPLES_IA_VILLES } from "@/content/villes/exemples-ia";
import { ficheLocale } from "@/content/villes/fiches-locales";
import { contenuDepuisEntree } from "./contenu-ville";
import type { DonneesOuvertesVille, SectionActivite } from "./donnees-ouvertes";
import { evaluerToutesLesVilles, type VerdictVille } from "./porte-qualite-ville";

const DOSSIER_DONNEES_OUVERTES = join(process.cwd(), "data", "villes-donnees-ouvertes");

function estObjet(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === "object" && valeur !== null;
}

function estSection(valeur: unknown): valeur is SectionActivite {
  return (
    estObjet(valeur) &&
    typeof valeur.section === "string" &&
    typeof valeur.libelle === "string" &&
    typeof valeur.etablissements === "number"
  );
}

/** Garde minimale : un JSON valide mais d'une autre forme est traité comme absent. */
function estDonneesOuvertes(valeur: unknown): valeur is DonneesOuvertesVille {
  if (!estObjet(valeur)) return false;
  const sources = valeur.sources;
  if (!estObjet(sources)) return false;
  return (
    typeof valeur.slug === "string" &&
    typeof valeur.codeInsee === "string" &&
    typeof valeur.collecteLe === "string" &&
    typeof valeur.population === "number" &&
    typeof valeur.epci === "string" &&
    typeof valeur.departement === "string" &&
    typeof valeur.region === "string" &&
    typeof valeur.etablissementsActifs === "number" &&
    Array.isArray(valeur.parSection) &&
    valeur.parSection.every(estSection) &&
    (valeur.creations12Mois === undefined || typeof valeur.creations12Mois === "number") &&
    typeof sources.geo === "string" &&
    typeof sources.entreprises === "string"
  );
}

/**
 * Lit `data/villes-donnees-ouvertes/<slug>.json`. Tolérant par construction : fichier
 * absent, illisible, JSON invalide ou JSON valide d'une autre forme → `undefined` (la
 * collecte n'a simplement pas encore eu lieu pour cette commune).
 *
 * `dossier` est injectable pour les tests ; l'appelant normal n'a rien à passer.
 */
export function lireDonneesOuvertes(
  slug: string,
  dossier: string = DOSSIER_DONNEES_OUVERTES,
): DonneesOuvertesVille | undefined {
  try {
    const brut = readFileSync(join(dossier, `${slug}.json`), "utf8");
    const donnees: unknown = JSON.parse(brut);
    return estDonneesOuvertes(donnees) ? donnees : undefined;
  } catch {
    return undefined;
  }
}

export interface LigneRapport extends VerdictVille {
  readonly nom: string;
  readonly population: number;
}

/** Une ligne par ville, triée par population décroissante puis slug (aucune mise en avant). */
export function rapportVilles(): ReadonlyArray<LigneRapport> {
  const contenus = VILLES.map((v) =>
    contenuDepuisEntree({
      slug: v.slug,
      nameFr: v.nameFr,
      copy: v.copy,
      economicData: v.economicData,
      fiche: ficheLocale(v.slug),
      donneesOuvertes: lireDonneesOuvertes(v.slug),
      exempleIa: EXEMPLES_IA_VILLES[v.slug]?.join(" "),
    }),
  );
  const verdicts = evaluerToutesLesVilles(contenus);
  return VILLES.map((v) => ({
    ...verdicts.get(v.slug)!,
    nom: v.nameFr,
    population: v.population,
  })).sort((a, b) => b.population - a.population || a.slug.localeCompare(b.slug));
}
