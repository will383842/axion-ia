/** « Visible par Google ? » d'une fiche de la console : ce que le public verrait (PUB-2). Pur, sans accès base. */
import type { TeamMember } from "../../../../prisma/generated/client";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe/regles";
import { visibiliteGoogle, type VisibiliteGoogle } from "@/lib/equipe/donnees/visibilite-google";

export function visibiliteDe(m: TeamMember): VisibiliteGoogle {
  // La page publique réécrit un slug non conforme (puis 404) : l'adresse n'est valide que si elle ressort telle quelle.
  let adresseValide = false;
  try {
    adresseValide =
      fichePublique(ficheDepuisMembre(m as unknown as MembrePublic).fiche)?.slug === m.slug;
  } catch {
    adresseValide = false;
  }
  return visibiliteGoogle(m, { adresseValide });
}
