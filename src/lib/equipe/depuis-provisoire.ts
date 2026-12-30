/**
 * Page d'un collaborateur contresigné qui n'a pas encore validé « Ma page » : MÊME gabarit que la page complète.
 *
 * On fabrique un `MembrePublic` neutre (prénom, département, ville seulement si choisie, avatar, aucune réponse)
 * et on le donne à `ficheDepuisMembre`, comme pour une personne du chemin v2. Rien de personnel n'est inventé :
 * ni parcours, ni citation, ni compétence, ni métier choisi, ni réseau, ni photo. Seule la date d'arrivée (mois et
 * année) vient de la contresignature.
 */
import type { FicheProvisoirePublique } from "./provisoire-lecture";
import { ficheDepuisMembre, type MembrePublic } from "./depuis-membre";
import { dateMajPageGenerique } from "./revision-generique";

export function membreDepuisProvisoire(f: FicheProvisoirePublique): MembrePublic {
  return {
    slug: f.slug,
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: "",
    headline: null,
    bioMd: null,
    skills: [],
    languages: [],
    // Le seul choix repris : celui fait en console. Aucune autre réponse n'existe sur une page provisoire.
    categoryAnswers:
      f.accord === "n"
        ? {}
        : { commun: { presenteeComme: f.accord === "f" ? "collaboratrice" : "collaborateur" } },
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: null,
    afficherVille: f.ville !== null,
    departmentCode: f.departementCode,
    locationLabel: f.ville ? `${f.ville} (${f.departementCode})` : null,
    latitude: null,
    longitude: null,
    showOnMap: false,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: f.provisoireEnLigneAt,
    // « Mis à jour le » visible : la même date que les plans du site.
    updatedAt: dateMajPageGenerique(f.provisoireEnLigneAt),
  };
}

export function ficheDepuisProvisoire(f: FicheProvisoirePublique) {
  return ficheDepuisMembre(membreDepuisProvisoire(f), { arriveeLe: f.signeAt });
}
