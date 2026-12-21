/**
 * Département déduit d'une adresse professionnelle : règle PURE, sans base ni horloge.
 *
 * Seul le DÉPARTEMENT sort de ce module : jamais la ville, la rue ni le code postal. On lit les codes postaux à cinq chiffres du texte
 * (hors boîtes postales) et on les rapproche d'un code de département connu
 * de `NOMS_DEPARTEMENTS`. Inconnu ou ambigu : `null` (jamais un département inventé).
 *
 *  · métropole : les deux premiers chiffres ; 20xxx est la Corse : 200xx et 201xx = 2A, 202xx à 209xx = 2B ;
 *  · outre-mer : 971xx à 976xx = 971 à 976 ; 980xx (Monaco), 986xx à 988xx (collectivités) : aucun département
 *    du site, donc `null` ;
 *  · 00xxx, 96xxx, 99xxx : `null`.
 */
import { NOMS_DEPARTEMENTS } from "./departements";

/** Département d'un code postal français à cinq chiffres, sinon `null`. */
export function departementDuCodePostal(codePostal: string | null | undefined): string | null {
  const cp = (codePostal ?? "").trim();
  if (!/^\d{5}$/.test(cp)) return null;
  let dep: string;
  if (cp.startsWith("20")) {
    const troisiemes = Number(cp.slice(0, 3));
    dep = troisiemes <= 201 ? "2A" : "2B";
  } else if (cp.startsWith("97")) {
    dep = cp.slice(0, 3);
  } else {
    dep = cp.slice(0, 2);
  }
  return Object.prototype.hasOwnProperty.call(NOMS_DEPARTEMENTS, dep) ? dep : null;
}

/** Ce qui précède un numéro de boîte postale ou de distribution spéciale : ce n'est pas un code postal. */
const AVANT_NUMERO_POSTAL =
  /(?:\bB\.?\s?P\.?|\bC\.?S\.?|\bT\.?S\.?A\.?|\bCEDEX|\bbo[iî]te\s+postale|\bcase\s+postale)\s*:?\s*(?:n[°o]\s*)?$/iu;

/** Un code postal est suivi du nom de la commune, ou termine l'adresse (virgule, point-virgule ou « France » compris). */
const APRES_CODE_POSTAL = /^\s*[-,;]?\s*(?:\p{L}|$)/u;

/**
 * Département d'une adresse libre, sinon `null`. Les nombres précédés de BP, CS, TSA, CEDEX, « boîte postale » sont
 * écartés (« 38000 Grenoble BP 20123 » : l'Isère, pas la Corse) ; on ne retient qu'un code suivi d'un nom de commune
 * ou placé en fin d'adresse. Deux codes restants qui donnent des départements DIFFÉRENTS : `null` (jamais un
 * département inventé).
 */
export function departementDepuisAdresse(adresse: string | null | undefined): string | null {
  const texte = adresse ?? "";
  const departements = new Set<string>();
  for (const m of texte.matchAll(/(?<!\d)\d{5}(?!\d)/g)) {
    const debut = m.index ?? 0;
    if (AVANT_NUMERO_POSTAL.test(texte.slice(0, debut))) continue;
    if (!APRES_CODE_POSTAL.test(texte.slice(debut + 5))) continue;
    const dep = departementDuCodePostal(m[0]);
    if (dep) departements.add(dep);
  }
  return departements.size === 1 ? [...departements][0]! : null;
}
