/**
 * Catalogue des illustrations de héros des familles Profil, Métier et Situation. Un nom inconnu (ou d'une autre
 * famille) donne le dessin de la famille : un lot de contenu ne peut pas laisser un héros vide.
 */
import { HeroMetier } from "./HeroMetier";
import { HeroProfil } from "./HeroProfil";
import { HeroSituation } from "./HeroSituation";
import type { DonneesDessin, FamilleDessinee } from "./types";

export const CATALOGUE: Readonly<Record<FamilleDessinee, ReadonlyArray<string>>> = {
  profil: ["carnet"],
  metier: ["atelier", "plateforme"],
  situation: ["chemin"],
};

export function nomRetenu(famille: FamilleDessinee, nom: string): string {
  return CATALOGUE[famille].includes(nom) ? nom : CATALOGUE[famille][0]!;
}

export function IllustrationHero({
  famille,
  nom,
  ...donnees
}: DonneesDessin & { famille: FamilleDessinee; nom: string }) {
  switch (famille) {
    case "profil":
      return <HeroProfil {...donnees} />;
    case "metier":
      return <HeroMetier {...donnees} nom={nomRetenu(famille, nom)} />;
    case "situation":
      return <HeroSituation {...donnees} />;
  }
}
