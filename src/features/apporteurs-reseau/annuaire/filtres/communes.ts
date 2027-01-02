/**
 * Communes de France (métropole et départements d'outre-mer) : propositions à partir d'un nom ou
 * d'un code postal, puis communes voisines à vol d'oiseau. Données livrées avec le code
 * (`communes-france.json`, voir sa `source`), lues par le serveur seulement, sans aucun appel.
 */
import "server-only";

import donnees from "./communes-france.json";

export const RAYON_VOISINES_KM = 15;
/** Borne du service : `communes_insee` en accepte 50. */
export const MAX_COMMUNES = 50;
const MAX_PROPOSITIONS = 20;
const SAISIE_MAX = 80;

export interface CommuneProposee {
  codeInsee: string;
  nom: string;
  departement: string;
}

interface Commune extends CommuneProposee {
  /** Nom comparé : sans accents, tirets ni apostrophes. */
  cle: string;
  codesPostaux: string[];
  /** `null` : point inconnu de la source, la commune n'a alors pas de voisines. */
  point: { latitude: number; longitude: number } | null;
  population: number;
}

/** Codes INSEE des arrondissements → code de leur ville. */
function villeDeLArrondissement(code: string): string | null {
  if (/^751(0[1-9]|1[0-9]|20)$/.test(code)) return "75056";
  if (/^6938[1-9]$/.test(code)) return "69123";
  if (/^132(0[1-9]|1[0-6])$/.test(code)) return "13055";
  return null;
}

export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\bste\b/g, "sainte")
    .replace(/\bst\b/g, "saint");
}

let index: Map<string, Commune> | undefined;

function communes(): Map<string, Commune> {
  index ??= new Map(
    donnees.lignes.split("\n").map((ligne) => {
      const [codeInsee = "", nom = "", cps = "", lat, lon, population] = ligne.split("|");
      return [
        codeInsee,
        {
          codeInsee,
          nom,
          departement: codeInsee.slice(0, codeInsee.startsWith("97") ? 3 : 2),
          cle: normaliser(nom),
          codesPostaux: cps ? cps.split(",") : [],
          point: lat && lon ? { latitude: Number(lat), longitude: Number(lon) } : null,
          population: Number(population || 0),
        },
      ];
    }),
  );
  return index;
}

export const communeConnue = (codeInsee: string): boolean => communes().has(codeInsee);

const proposee = ({ codeInsee, nom, departement }: Commune): CommuneProposee => ({
  codeInsee,
  nom,
  departement,
});

const parPopulation = (a: Commune, b: Commune) =>
  b.population - a.population || (a.codeInsee < b.codeInsee ? -1 : 1);

/**
 * Nom (entier ou son début) ou code postal à 5 chiffres. Les noms exacts d'abord, puis les plus
 * peuplées. Saisie vide, trop longue ou qui n'est pas un nom : rien.
 */
export function proposerCommunes(saisie: string): CommuneProposee[] {
  if (typeof saisie !== "string") return [];
  const brut = saisie.trim();
  if (!brut || brut.length > SAISIE_MAX || !/^[\p{L}\p{M}0-9 '’.-]+$/u.test(brut)) return [];
  const toutes = [...communes().values()];
  if (/^[0-9]+$/.test(brut)) {
    // Un code postal peut couvrir plusieurs dizaines de communes : toutes sont rendues.
    return /^[0-9]{5}$/.test(brut)
      ? toutes
          .filter((c) => c.codesPostaux.includes(brut))
          .sort(parPopulation)
          .map(proposee)
      : [];
  }
  const cle = normaliser(brut);
  if (!cle) return [];
  return toutes
    .filter((c) => c.cle === cle || (cle.length >= 2 && c.cle.startsWith(cle)))
    .sort((a, b) => Number(b.cle === cle) - Number(a.cle === cle) || parPopulation(a, b))
    .slice(0, MAX_PROPOSITIONS)
    .map(proposee);
}

function km(a: NonNullable<Commune["point"]>, b: NonNullable<Commune["point"]>): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Distance à vol d'oiseau ; `null` si l'un des deux points est inconnu. */
export function distanceKm(a: string, b: string): number | null {
  const pa = communes().get(a)?.point;
  const pb = communes().get(b)?.point;
  return pa && pb ? km(pa, pb) : null;
}

/**
 * La commune d'abord, puis les plus proches dans le rayon, 50 codes au plus. Un arrondissement de
 * Paris, Lyon ou Marseille (aucun point à la source) : le sien, sa ville entière (que le service
 * étend à tous ses arrondissements), puis les voisines de la ville. Code inconnu : rien.
 */
export function communesVoisines(codeInsee: string): string[] {
  const choisie = communes().get(codeInsee);
  if (!choisie) return [];
  const ville = villeDeLArrondissement(codeInsee);
  const tete = ville ? [codeInsee, ville] : [codeInsee];
  const centre = communes().get(ville ?? codeInsee)?.point;
  if (!centre) return tete;
  const proches: { code: string; d: number }[] = [];
  for (const c of communes().values()) {
    if (!c.point || tete.includes(c.codeInsee)) continue;
    const d = km(centre, c.point);
    if (d <= RAYON_VOISINES_KM) proches.push({ code: c.codeInsee, d });
  }
  proches.sort((a, b) => a.d - b.d || (a.code < b.code ? -1 : 1));
  return [...tete, ...proches.map((p) => p.code)].slice(0, MAX_COMMUNES);
}
