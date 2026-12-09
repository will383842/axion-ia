import { ENTETE_FACULTATIF } from "./textes/commun";
import { VISUELS_PAR_RESEAU } from "./zones";
import type { ReseauKit } from "./types";

/**
 * Le `ReseauKit` Google Business (plan § 4.6, § 7.5). Facultatif, sans obligation. Les trois images ne portent
 * aucun texte ni logo (règle Google) ; le descriptif sans lien (≤ 750) va dans « Description », le lien dans
 * « Site Web ».
 */
export const GOOGLE_BUSINESS: ReseauKit = {
  cle: "google-business",
  nom: "Google Business",
  ordre: 5,
  pourquoi: "Les entreprises de votre secteur vous trouvent sur Google Maps.",
  dureeEstimee: "20 minutes, puis la validation par Google",
  visuels: VISUELS_PAR_RESEAU["google-business"],
  champs: [{ champ: "Description", longueur: "long-sans-lien", max: 750, lienPermis: false }],
  champLien: "Site Web",
  etapes: [
    {
      numero: 1,
      titre: "Créez votre fiche",
      texte:
        "Ouvrez business.google.com, touchez « Créer un profil », puis indiquez votre nom et votre activité.",
    },
    {
      numero: 2,
      titre: "Indiquez votre zone",
      texte:
        "Choisissez « Je me déplace chez mes clients » seulement si c'est vrai : vous rencontrez réellement vos clients chez eux. Votre adresse reste alors privée. Indiquez votre ville ou votre département.",
    },
    {
      numero: 3,
      titre: "Ajoutez votre page",
      texte: "Dans « Site Web », collez l'adresse de votre page : {urlCourte}.",
      action: { type: "copier", longueur: "lien" },
      repereEcran: "le champ « Site Web » des informations de la fiche",
    },
    {
      numero: 4,
      titre: "Validez votre fiche",
      texte:
        "Google veut s'assurer que la fiche est bien la vôtre. Suivez simplement ce qu'il propose : souvent une courte vidéo de votre activité, ou un code reçu par e-mail ou par SMS.",
    },
    {
      numero: 5,
      titre: "Ajoutez vos photos",
      texte: "Ajoutez votre logo (votre photo carrée), la couverture et votre photo.",
      action: {
        type: "telecharger",
        visuels: ["gbp-logo", "gbp-couverture", "gbp-photo"],
      },
      repereEcran: "la rubrique « Photos » de votre fiche",
    },
    {
      numero: 6,
      titre: "Collez votre description",
      texte:
        "Dans « Description », collez ce texte. Google n'accepte pas les liens à cet endroit : le vôtre est déjà dans « Site Web ».",
      action: { type: "copier", longueur: "long-sans-lien" },
      repereEcran: "le champ « Description » des informations de la fiche",
    },
  ],
  avertissements: [
    ENTETE_FACULTATIF,
    "Ne créez cette fiche que si vous exercez cette activité vous-même et recevez ou rencontrez vos clients. Google refuse les fiches d'intermédiaires qui ne rendent pas eux-mêmes le service.",
    "Cette fiche est celle de votre activité, sous votre propre statut professionnel. Le nom de la fiche est votre nom ou celui de votre entreprise : n'y ajoutez pas « Axion-IA.com » (Google refuse les noms modifiés).",
    "Google vérifie chaque fiche, souvent par une courte vidéo : comptez quelques jours.",
  ],
};
