/**
 * Catalogue des illustrations de héros des familles Profil, Métier et Situation. Un nom inconnu donne le dessin de
 * la famille, pour ne jamais laisser un héros vide ; le contrôle (`controle.ts`) refuse ce nom avant l'ouverture.
 */
import { HeroMetier } from "./HeroMetier";
import { HeroProfil } from "./HeroProfil";
import { HeroSituation } from "./HeroSituation";
import { CATALOGUE, type DonneesDessin, type FamilleDessinee } from "./types";

export { CATALOGUE };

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
      // Le magasin est dessiné une seule fois, avec les métiers.
      return nom === "magasin" ? (
        <HeroMetier {...donnees} nom={nom} />
      ) : (
        <HeroProfil {...donnees} nom={nomRetenu(famille, nom)} />
      );
    case "metier":
      return <HeroMetier {...donnees} nom={nomRetenu(famille, nom)} />;
    case "situation":
      return <HeroSituation {...donnees} />;
  }
}
