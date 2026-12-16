/**
 * Départements limitrophes (module PUR, données géographiques publiques), pour proposer à une
 * personne la zone voisine quand son département compte peu ou pas de collaborateurs.
 *
 * Métropole seulement (Corse comprise : 2A et 2B se touchent). Les départements d'outre-mer sont
 * des îles distinctes : aucun voisin terrestre, la liste est vide. Les frontières avec un autre
 * pays ne comptent pas. La relation est symétrique par construction (chaque paire est déclarée
 * une fois, puis lue dans les deux sens).
 */
import { NOMS_DEPARTEMENTS } from "./departements";

/** Chaque département, suivi de voisins ; une paire déclarée dans un sens vaut dans l'autre. */
const VOISINS_DECLARES: Readonly<Record<string, ReadonlyArray<string>>> = {
  "01": ["38", "39", "69", "71", "73", "74"],
  "02": ["08", "51", "59", "60", "77", "80"],
  "03": ["18", "23", "42", "58", "63", "71"],
  "04": ["05", "06", "13", "26", "83", "84"],
  "05": ["26", "38", "73"],
  "06": ["83"],
  "07": ["26", "30", "42", "43", "48"],
  "08": ["51", "55"],
  "09": ["11", "31", "66"],
  "10": ["21", "51", "52", "77", "89"],
  "11": ["31", "34", "66", "81"],
  "12": ["15", "30", "34", "46", "48", "81", "82"],
  "13": ["30", "83", "84"],
  "14": ["27", "50", "61"],
  "15": ["19", "43", "46", "48", "63"],
  "16": ["17", "24", "79", "86", "87"],
  "17": ["24", "33", "79", "85"],
  "18": ["23", "36", "41", "45", "58"],
  "19": ["23", "24", "46", "63", "87"],
  "21": ["39", "52", "58", "70", "71", "89"],
  "22": ["29", "35", "56"],
  "23": ["36", "63", "87"],
  "24": ["33", "46", "47", "87"],
  "25": ["39", "70", "90"],
  "26": ["38", "84"],
  "27": ["28", "60", "61", "76", "78", "95"],
  "28": ["41", "45", "61", "72", "78", "91"],
  "29": ["56"],
  "2A": ["2B"],
  "30": ["34", "48", "84"],
  "31": ["32", "65", "81", "82"],
  "32": ["40", "47", "64", "65", "82"],
  "33": ["40", "47"],
  "34": ["81"],
  "35": ["44", "49", "50", "53", "56"],
  "36": ["37", "41", "86", "87"],
  "37": ["41", "49", "72", "86"],
  "38": ["42", "69", "73"],
  "39": ["70", "71"],
  "40": ["47", "64"],
  "41": ["45", "72"],
  "42": ["43", "63", "69", "71"],
  "43": ["48", "63"],
  "44": ["49", "56", "85"],
  "45": ["58", "77", "89", "91"],
  "46": ["47", "82"],
  "47": ["82"],
  "49": ["53", "72", "79", "85", "86"],
  "50": ["53", "61"],
  "51": ["52", "55", "77"],
  "52": ["55", "70", "88"],
  "53": ["61", "72"],
  "54": ["55", "57", "67", "88"],
  "55": ["57", "88"],
  "57": ["67"],
  "58": ["71", "89"],
  "60": ["76", "77", "80", "95"],
  "59": ["62", "80"],
  "61": ["72"],
  "62": ["80"],
  "64": ["65"],
  "67": ["68", "88"],
  "68": ["88", "90"],
  "69": ["71"],
  "70": ["88", "90"],
  "73": ["74"],
  "75": ["92", "93", "94"],
  "76": ["80"],
  "77": ["89", "91", "93", "94", "95"],
  "78": ["91", "92", "95"],
  "79": ["85", "86"],
  "81": ["82"],
  "83": ["84"],
  "86": ["87"],
  "88": ["90"],
  "89": ["10"],
  "91": ["92", "94"],
  "92": ["93", "94", "95"],
  "93": ["94", "95"],
};

function construire(): ReadonlyMap<string, ReadonlyArray<string>> {
  const m = new Map<string, Set<string>>();
  for (const code of Object.keys(NOMS_DEPARTEMENTS)) m.set(code, new Set());
  for (const [a, liste] of Object.entries(VOISINS_DECLARES)) {
    for (const b of liste) {
      if (a === b || !m.has(a) || !m.has(b)) continue;
      m.get(a)?.add(b);
      m.get(b)?.add(a);
    }
  }
  const out = new Map<string, ReadonlyArray<string>>();
  for (const [code, set] of m) out.set(code, [...set].sort());
  return out;
}

const LIMITROPHES = construire();

/** Départements limitrophes d'un code (triés, sans doublon) ; code inconnu ou outre-mer : `[]`. */
export function departementsLimitrophes(code: string): ReadonlyArray<string> {
  return LIMITROPHES.get(code.trim().toUpperCase()) ?? [];
}

/** Tous les codes de département connus (métropole et outre-mer), triés. */
export function tousLesCodesDepartement(): string[] {
  return Object.keys(NOMS_DEPARTEMENTS).sort();
}

/** Code normalisé (« 1 » → « 01 », « 2a » → « 2A ») s'il est connu, sinon `null`. */
export function codeDepartementNormal(brut: string | null | undefined): string | null {
  const c = (brut ?? "").trim().toUpperCase();
  const n = /^\d$/.test(c) ? `0${c}` : c;
  return Object.prototype.hasOwnProperty.call(NOMS_DEPARTEMENTS, n) ? n : null;
}
