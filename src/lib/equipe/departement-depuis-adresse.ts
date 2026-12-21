/**
 * Département déduit d'une adresse professionnelle : règle PURE, sans base ni horloge.
 *
 * Seul le DÉPARTEMENT sort de ce module : jamais la ville, la rue ni le code postal. On lit le DERNIER code postal
 * à cinq chiffres du texte (il suit la rue, précède la commune) et on le rapproche d'un code de département connu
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

/** Département de la dernière « mention » de code postal d'une adresse libre, sinon `null`. */
export function departementDepuisAdresse(adresse: string | null | undefined): string | null {
  const texte = adresse ?? "";
  const trouves = texte.match(/(?<!\d)\d{5}(?!\d)/g);
  if (!trouves || trouves.length === 0) return null;
  return departementDuCodePostal(trouves[trouves.length - 1]);
}
