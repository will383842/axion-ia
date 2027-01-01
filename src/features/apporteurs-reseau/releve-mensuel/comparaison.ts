/**
 * Relevé mensuel : « les données ont-elles changé depuis le contenu figé ? ». Module PUR.
 *
 * SEULE comparaison d'`empreinteControle` (envoi, rectificatif). Un relevé figé avant un changement de
 * libellé de palier reste comparable : à défaut d'égalité, le même calcul est refait avec l'ancien
 * libellé. Montants, lignes, dates et noms restent comparés à l'identique. Rien n'est réécrit ici.
 */
import { aUnLibelleAncien, calculerReleve } from "./calcul";
import { empreinteControle } from "./empreinte";
import type { ContenuReleveV1, EntreeReleve } from "./types";

export function memesDonnees(
  entree: EntreeReleve,
  frais: ContenuReleveV1,
  stocke: ContenuReleveV1,
): boolean {
  const figee = empreinteControle(stocke);
  if (empreinteControle(frais) === figee) return true;
  // Sans ligne concernée, le second calcul rendrait le même contenu.
  if (!entree.commissions.some((c) => aUnLibelleAncien(c.palier))) return false;
  return empreinteControle(calculerReleve(entree, { libellesAnciens: true }).contenu) === figee;
}
