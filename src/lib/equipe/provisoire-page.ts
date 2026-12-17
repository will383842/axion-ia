/**
 * Prépare le contenu de la page provisoire à partir de FAITS réels (conception « page provisoire », § 5.3) :
 * date d'arrivée, lien vers la page du département (toujours indexée), prénoms des collaborateurs proches déjà publiés.
 * Aucune phrase inventée. Module serveur (lit la liste publiée).
 */
import { getRegionByDepartement } from "@/content/villes/core";
import {
  gabaritProvisoire,
  type GabaritProvisoire,
} from "@/features/apporteurs-reseau/page-provisoire-regles";
import { listPublishedMembers } from "./collaborateurs";
import { initiales } from "./regles";
import type { FicheProvisoirePublique } from "./provisoire-lecture";
import { cheminDepartement } from "./zone";

const PLAFOND_PROCHES = 3;

export interface PageProvisoirePreparee {
  gabarit: GabaritProvisoire;
  initiales: string;
  /** Adresse canonique relative (`/equipe/<slug>`). */
  chemin: string;
}

export async function preparerPageProvisoire(
  fiche: FicheProvisoirePublique,
): Promise<PageProvisoirePreparee> {
  const region = getRegionByDepartement(fiche.departementCode);
  const urlDepartement = region ? cheminDepartement(region.slug, fiche.departementCode) : null;
  let proches: string[] = [];
  try {
    const publies = await listPublishedMembers();
    proches = publies
      .filter((m) => m.departmentCode === fiche.departementCode && m.slug !== fiche.slug)
      .map((m) => m.firstName)
      .slice(0, PLAFOND_PROCHES);
  } catch {
    proches = [];
  }
  const gabarit = gabaritProvisoire(
    {
      prenom: fiche.prenom,
      ville: fiche.ville,
      codeDepartement: fiche.departementCode,
      afficherVille: fiche.ville !== null,
    },
    {
      signeAt: fiche.signeAt,
      // `cheminDepartement` rend `/fr/...` : le lien interne localisé n'a pas le préfixe de langue.
      urlDepartement: urlDepartement ? urlDepartement.replace(/^\/fr/, "") : null,
      collaborateursProches: proches,
    },
  );
  return {
    gabarit,
    initiales: initiales({
      prenom: fiche.prenom,
      nomComplet: fiche.prenom,
      estDirigeantPrincipal: false,
      slug: fiche.slug,
    }),
    chemin: `/equipe/${fiche.slug}`,
  };
}
