/**
 * Lieu public d'un département quand la personne n'a choisi que son département : le NOM du département seul
 * (« Vendée »), jamais le chef-lieu qu'elle n'a pas choisi, jamais « département 85 ».
 * Une ville choisie par la personne se traite ailleurs (« Ville, Département »).
 */
import { nomDepartementSansArticle } from "./departements";

export function lieuDuDepartement(code: string | null | undefined): string | null {
  const c = (code ?? "").trim().toUpperCase();
  const normal = /^\d$/.test(c) ? `0${c}` : c;
  return nomDepartementSansArticle(normal) ?? null;
}
