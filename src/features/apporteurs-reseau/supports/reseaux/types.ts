/**
 * Types du catalogue « Kit réseaux » (plan PLAN-KIT-RESEAUX-2026-12-09, § 3). Recopiés tels quels : tout
 * changement passe par le pilote du chantier, jamais par un développeur de réseau.
 */
import type { PaletteFiche } from "@/lib/equipe/palette";

/** Ordre du parcours voulu par Will : Facebook → Instagram → LinkedIn → TikTok → Google Business. */
export const CLES_RESEAUX = [
  "facebook",
  "instagram",
  "linkedin",
  "tiktok",
  "google-business",
] as const;
export type CleReseau = (typeof CLES_RESEAUX)[number];

export type Appareil = "telephone" | "ordinateur" | "les-deux";

/** Rectangle en pixels du FICHIER (origine en haut à gauche). */
export interface Rect {
  x: number;
  y: number;
  l: number;
  h: number;
}

/** Zone où l'image est vue rognée ou masquée sur un appareil (ce qui est hors de `visible` n'est pas vu). */
export interface Recadrage {
  appareil: Exclude<Appareil, "les-deux">;
  /** Partie du fichier réellement visible sur cet appareil. */
  visible: Rect;
  /** Zones masquées par l'interface (photo de profil, boutons, légende…), à laisser sans texte. */
  masquees: readonly Rect[];
  /** Largeur à laquelle la partie visible s'affiche, en px CSS (sert au contrôle de lisibilité). */
  largeurAffichee: number;
  /** Forme du rognage : la photo de profil et la couverture « À la une » sont rondes. */
  forme: "rectangle" | "cercle";
}

export type NatureVisuel =
  | "photo-profil" // carré, rogné en cercle
  | "banniere" // couverture Facebook / LinkedIn
  | "publication-epinglee" // Instagram 3:4, TikTok 9:16 : rôle de bannière (E2)
  | "a-la-une" // couverture de story à la une Instagram
  | "photo-activite"; // Google Business

export interface SpecVisuel {
  /** Identifiant stable, utilisé dans l'URL de 59 : `<réseau>/<id>`. Ex. « couverture ». */
  id: string;
  nature: NatureVisuel;
  appareil: Appareil;
  libelle: string; // « Bannière pour téléphone »
  usage: string; // une phrase : où la poser
  largeur: number;
  hauteur: number;
  /** Zone où TOUT texte et le repère Axion-IA.com doivent tenir (intersection de tous les recadrages). */
  zoneUtile: Rect;
  recadrages: readonly Recadrage[];
  /**
   * Le repère Axion-IA.com : le logo officiel sur TOUS les visuels (v4.1), avec le cachet « réseau national » pour
   * `logo+cachet`. `aucun` : Google Business couverture et photo d'équipe (photo réelle, aucun mot).
   */
  repere: "logo" | "logo+cachet" | "texte" | "aucun";
  /** Visuel de la console (pour Will), jamais montré à la personne (Google Business : logo et couverture de la fiche). */
  reserveConsole?: boolean;
  /** Zones où le texte, le logo et le cachet tiennent à coup sûr, sur téléphone ET sur ordinateur (SPEC § 4.0). */
  zonesSures?: readonly Rect[];
  /** Texte en surimpression permis (Google Business : non). */
  texteSurImage: boolean;
  format: "png";
  /** Plafond d'octets du réseau (le plus strict des réseaux qui reçoivent ce fichier). */
  octetsMax: number;
  /** Nom de fichier proposé au téléchargement, sans accent : « axion-ia-com-facebook-couverture-camille.png ». */
  nomFichier: (prenom: string) => string;
  /** Clé du gabarit qui le dessine (registre de `rendu.ts`). */
  gabarit: CleGabarit;
}

export type CleGabarit =
  | "photo-profil"
  | "photo-profil-cachet"
  | "facebook-couverture"
  | "linkedin-banniere"
  | "instagram-publication"
  | "instagram-a-la-une-moi"
  | "instagram-a-la-une-secteurs"
  | "instagram-a-la-une-journee"
  | "instagram-a-la-une-avis"
  | "instagram-a-la-une-contact"
  | "tiktok-publication"
  | "gbp-logo"
  | "gbp-couverture"
  | "gbp-photo";

/** Où va chaque longueur du descriptif dans un réseau. */
export interface ChampTexte {
  /** Nom du champ tel que l'application l'affiche (« Intro », « Bio », « Infos », « Titre »…). */
  champ: string;
  longueur: LongueurDescriptif;
  /** Limite de caractères du réseau pour ce champ. */
  max: number;
  /** Le lien peut-il y figurer ? */
  lienPermis: boolean;
}

export type LongueurDescriptif = "titre" | "court" | "moyen" | "long";

export interface EtapeParcours {
  numero: number;
  titre: string; // impératif doux, ≤ 60 caractères : « Posez votre bannière »
  texte: string; // ≤ 220 caractères, vouvoiement, sans « ! »
  /** Ce que l'étape fait télécharger ou copier. */
  action?:
    | { type: "telecharger"; visuels: readonly string[] }
    | {
        type: "copier";
        /** `lien-fiche-google` / `lien-avis-google` : les liens officiels de `src/content/marque/google.ts`. */
        longueur: LongueurDescriptif | "lien" | "lien-fiche-google" | "lien-avis-google";
      };
  /** Repère visuel de l'application, ex. « l'icône appareil photo sur la couverture ». */
  repereEcran?: string;
}

export interface ReseauKit {
  cle: CleReseau;
  nom: string; // « Facebook »
  ordre: number; // 1 à 5
  /** Phrase d'en-tête : pourquoi, en une ligne, sans promesse chiffrée. */
  pourquoi: string;
  dureeEstimee: string; // « 10 minutes »
  visuels: readonly SpecVisuel[];
  champs: readonly ChampTexte[];
  /** Où coller le lien de la page (le nom du champ dans l'application). */
  champLien: string;
  /** Parcours sans la personne (pur) ; les textes sont adaptés par `parcoursPour`. */
  etapes: readonly EtapeParcours[];
  /** Mentions propres au réseau (TikTok : lien cliquable sous condition ; Google : règles de nom). */
  avertissements: readonly string[];
}

/** Ce que le kit sait de la personne. Tout vient de sa page publique EN LIGNE (jamais du dossier brut). */
export interface PersonneKit {
  slug: string;
  /** Nom affiché par la page : prénom seul (FichePublique.nom). */
  nom: string;
  accord: "f" | "m";
  /** `defaut` : kit « sans page », aux couleurs par défaut du site (aucune palette de fiche). */
  palette: PaletteFiche | "defaut";
  /** Couleurs choisies pour les images (`couleurs.ts`) ; absentes : celles de `palette`. Aucun mot n'en dépend. */
  couleurs?: PaletteFiche | "defaut";
  /** « à Lyon » ou « dans le Rhône » (`lieuApres`), ou null. */
  lieu: string | null;
  /** Ville ou nom du département, nu, pour les visuels (« Lyon », « Rhône »), ou null. */
  lieuCourt: string | null;
  /** Intitulé de la page (`fonction`), nettoyé, ≤ 60 caractères, ou null. */
  intitule: string | null;
  /** Secteurs de la page (`metiers[].nom`), 0 à 5, dans l'ordre de la page. */
  secteurs: readonly string[];
  /** `${SITE_URL}/fr/equipe/${slug}` */
  url: string;
  /** « axion-ia.com/fr/equipe/<slug> » : affiché sur les visuels et dans les bios. */
  urlCourte: string;
  /** Jeton de la photo publique validée, ou null (pas de photo de profil sans photo). */
  jetonPhoto: string | null;
  /**
   * Kit « sans page » : la personne n'a pas de page en ligne. Seul le PRÉNOM vient du dossier ; ni nom, ni ville, ni secteur ;
   * `accord` n'est alors qu'un repli de type (jamais lu : mention neutre) ; `url` est l'accueil d'Axion-IA.com ;
   * la photo est celle de la fiche envoyée et acceptée (`jetonPhoto`), sinon le monogramme de l'initiale.
   */
  sansPage?: true;
  /**
   * « Ans de métier » de la page (écart entre l'année de mise à jour et la première année du parcours), ou
   * `null` : la carte brique disparaît et le visuel prend sa variante « sans métier ». Jamais de chiffre inventé.
   */
  metier?: number | null;
  /** Code du département (« 69 »), ou null : sert la silhouette et le libellé « Lyon · 69 ». */
  codeDep?: string | null;
  /** Position de la ville dans le repère du contour du département (point brique), ou null. */
  pointVille?: { x: number; y: number } | null;
}

export type EtatKit =
  | { etat: "pret"; personne: PersonneKit }
  /** Pas de page en ligne mais un dossier signé : kit sobre (prénom seul, accueil du site). `refusPage` : « Je ne souhaite pas de page ». */
  | { etat: "sans-page"; personne: PersonneKit; refusPage: boolean }
  | { etat: "page-hors-ligne" } // l'espace dit : « Votre kit s'ouvre quand votre page est en ligne. »
  | { etat: "sans-accord" } // femme / homme non renseigné : « Indiquez-le dans Ma page web. »
  | { etat: "indisponible" }; // erreur de lecture : jamais d'exception vers la route

export interface DescriptifPersonne {
  titre: string; // ≤ 220 (titre LinkedIn)
  court: string; // ≤ 80  (TikTok, Intro Facebook)
  moyen: string; // ≤ 150 (bio Instagram)
  long: string; // ≤ 1 200, se termine par le lien (Infos LinkedIn)
}

export interface KitPersonne {
  personne: PersonneKit;
  descriptif: DescriptifPersonne;
  reseaux: readonly (ReseauKit & { etapesAdaptees: readonly EtapeParcours[] })[];
}

export interface FichierKit {
  octets: Buffer;
  type: "image/png" | "image/svg+xml";
  nomFichier: string;
  largeur: number;
  hauteur: number;
}
