/**
 * Dimensions et zones de sécurité de tous les visuels du kit (plan, § 4). UN SEUL endroit : si un réseau
 * change ses formats, on corrige ici et nulle part ailleurs. Pixels du FICHIER, origine en haut à gauche.
 *
 * Les chiffres viennent de sources secondaires concordantes (fin 2026, plan § 12) et de la SPEC v4.1 du kit
 * (maquettes-v4/SPEC.md § 4.0) : les zones sûres sont à vérifier sur un vrai téléphone à la mise en ligne.
 */
import type { CleReseau, Rect, Recadrage, SpecVisuel } from "./types";

const Mo = 1024 * 1024;

const rect = (x: number, y: number, l: number, h: number): Rect => ({ x, y, l, h });
const tout = (l: number, h: number): Rect => rect(0, 0, l, h);

/** `axion-ia-com-<réseau>-<id>-<prenom>.png` (prénom seul, jamais le lieu), sans accent ni caractère hors a-z 0-9 tiret. */
function nom(prefixe: string): (prenom: string) => string {
  return (prenom) => {
    const propre = prenom
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return `axion-ia-com-${prefixe}-${propre}.png`;
  };
}

// ── Photo de profil : commune aux 4 réseaux à photo (SPEC § 4.1) ──────────────────────────────
const PROFIL = 1080;
const CERCLE_PROFIL = rect(0, 0, PROFIL, PROFIL);
const recadragesProfil: readonly Recadrage[] = [
  {
    appareil: "telephone",
    visible: CERCLE_PROFIL,
    masquees: [],
    largeurAffichee: 110,
    forme: "cercle",
  },
  {
    appareil: "ordinateur",
    visible: CERCLE_PROFIL,
    masquees: [],
    largeurAffichee: 400,
    forme: "cercle",
  },
];
/** Tout repère (logo, cachet) tient dans le cercle de rayon 540 : on en garde le carré circonscrit comme zone utile. */
export const RAYON_UTILE_PROFIL = 540;
const ZONE_PROFIL = rect(0, 0, 1080, 1080);

/** Par défaut : la photo ronde à double anneau, avec le logo officiel. */
export const PHOTO_PROFIL: SpecVisuel = {
  id: "photo-profil",
  nature: "photo-profil",
  appareil: "les-deux",
  libelle: "Photo de profil avec le logo",
  usage: "Votre photo de profil, avec le logo Axion-IA.com : c'est la version à choisir.",
  largeur: PROFIL,
  hauteur: PROFIL,
  zoneUtile: ZONE_PROFIL,
  recadrages: recadragesProfil,
  repere: "logo",
  texteSurImage: true,
  format: "png",
  octetsMax: 5 * Mo,
  nomFichier: nom("photo-profil"),
  gabarit: "photo-profil",
};

export const PHOTO_PROFIL_CACHET: SpecVisuel = {
  ...PHOTO_PROFIL,
  id: "photo-profil-cachet",
  libelle: "Photo de profil avec le logo et le cachet",
  usage: "Votre photo de profil, avec le logo et le cachet « Axion-IA.com » de votre ville.",
  repere: "logo+cachet",
  nomFichier: nom("photo-profil-cachet"),
  gabarit: "photo-profil-cachet",
};

/** Visuels communs : servis sous chaque réseau à photo (`<réseau>/photo-profil`). */
export const PHOTOS_PROFIL: readonly SpecVisuel[] = [PHOTO_PROFIL, PHOTO_PROFIL_CACHET];

// ── Facebook : UN fichier 1640 × 924 pour les deux appareils (SPEC § 4.3) ─────────────────────
/**
 * Bande centrale y 16–84 % (148–776) ET 70 % centraux en largeur (x 246–1394). La photo de profil recouvre le bas
 * gauche : sur ordinateur x 64–400 dès y 576, sur téléphone x 67–613 dès y 554. Donc la photo du visuel reste AU-DESSUS
 * de y 554 (colonne gauche), et le texte vit dans la colonne de droite, qui n'est jamais recouverte.
 */
export const ZONE_FACEBOOK_TEXTE = rect(640, 170, 750, 580);
export const ZONE_FACEBOOK_PHOTO = rect(280, 170, 300, 380);
const FB_ZONE = ZONE_FACEBOOK_TEXTE;
const FACEBOOK: SpecVisuel = {
  id: "couverture",
  nature: "banniere",
  appareil: "les-deux",
  libelle: "Couverture (ordinateur et téléphone)",
  usage:
    "Votre photo de couverture Facebook : un seul fichier, correct sur ordinateur et sur téléphone.",
  largeur: 1640,
  hauteur: 924,
  zoneUtile: FB_ZONE,
  zonesSures: [ZONE_FACEBOOK_TEXTE, ZONE_FACEBOOK_PHOTO],
  recadrages: [
    {
      appareil: "ordinateur",
      visible: rect(0, 150, 1640, 624),
      // Photo de profil ≈ Ø 336, centre (232, 744).
      masquees: [rect(64, 576, 336, 198)],
      largeurAffichee: 820,
      forme: "rectangle",
    },
    {
      appareil: "telephone",
      visible: tout(1640, 924),
      // Photo de profil ≈ Ø 546, centre (340, 827).
      masquees: [rect(162, 554, 338, 86), rect(67, 640, 546, 284)],
      largeurAffichee: 390,
      forme: "rectangle",
    },
  ],
  repere: "logo",
  texteSurImage: true,
  format: "png",
  octetsMax: 8 * Mo,
  nomFichier: nom("facebook-couverture"),
  gabarit: "facebook-couverture",
};

// ── LinkedIn : UN SEUL fichier 1584 × 396 pour les deux appareils (SPEC § 4.2) ────────────────
/**
 * Rien dans les 28 % de gauche (x < 444, photo de profil sur ordinateur), marge de 8 % en haut et en bas (y 32–364).
 * Sur téléphone la photo de profil monte jusqu'à x 574 dès y 197 : la rangée du haut (photo du visuel, prénom, logo)
 * s'étend de x 460 à 1316 (le téléphone garde jusqu'à 1356, 40 px de marge) jusqu'à y 186 ; l'étiquette, dessous, commence à x 580.
 */
export const ZONE_LINKEDIN_HAUT = rect(460, 36, 856, 150);
export const ZONE_LINKEDIN_BAS = rect(580, 188, 700, 176);
const LI_ZONE_HAUTE = ZONE_LINKEDIN_HAUT;
const LINKEDIN: SpecVisuel = {
  id: "banniere",
  nature: "banniere",
  appareil: "les-deux",
  libelle: "Couverture (ordinateur et téléphone)",
  usage: "Votre image de fond LinkedIn : un seul fichier, correct sur ordinateur et sur téléphone.",
  largeur: 1584,
  hauteur: 396,
  zoneUtile: LI_ZONE_HAUTE,
  zonesSures: [ZONE_LINKEDIN_HAUT, ZONE_LINKEDIN_BAS],
  recadrages: [
    {
      appareil: "ordinateur",
      visible: tout(1584, 396),
      // Photo de profil ≈ Ø 300, centre (197, 350).
      masquees: [rect(47, 200, 300, 196)],
      largeurAffichee: 804,
      forme: "rectangle",
    },
    {
      appareil: "telephone",
      visible: rect(228, 0, 1128, 396),
      // Photo de profil ≈ Ø 300, centre (424, 347).
      masquees: [rect(274, 197, 300, 199)],
      largeurAffichee: 390,
      forme: "rectangle",
    },
  ],
  repere: "logo",
  texteSurImage: true,
  format: "png",
  octetsMax: 8 * Mo,
  nomFichier: nom("linkedin-banniere"),
  gabarit: "linkedin-banniere",
};

// ── Instagram (pas de bannière : publication épinglée, plan E2) ───────────────────────────────
/** Cadre 4:5 central (1080 × 1350 : y 45–1395) moins 80 px de marge. */
export const ZONE_INSTAGRAM = rect(80, 125, 920, 1190);
const IG_PUBLICATION: SpecVisuel = {
  id: "publication-epinglee",
  nature: "publication-epinglee",
  appareil: "les-deux",
  libelle: "Publication de présentation à épingler",
  usage: "Une publication à épingler en haut de votre profil : elle joue le rôle de bannière.",
  largeur: 1080,
  hauteur: 1440,
  zoneUtile: ZONE_INSTAGRAM,
  zonesSures: [ZONE_INSTAGRAM],
  recadrages: [
    {
      appareil: "telephone",
      visible: tout(1080, 1440),
      masquees: [],
      largeurAffichee: 390,
      forme: "rectangle",
    },
    {
      appareil: "ordinateur",
      visible: tout(1080, 1440),
      masquees: [],
      largeurAffichee: 600,
      forme: "rectangle",
    },
  ],
  repere: "logo",
  texteSurImage: true,
  format: "png",
  octetsMax: 8 * Mo,
  nomFichier: nom("instagram-publication-epinglee"),
  gabarit: "instagram-publication",
};

/** Cercle central de diamètre 760 (centre 540,960) : on en garde le carré circonscrit. */
const IG_CERCLE = rect(160, 580, 760, 760);
export const COUVERTURES_A_LA_UNE = [
  ["moi", "Moi"],
  ["secteurs", "Secteurs"],
  ["journee", "Journée IA"],
  ["avis", "Avis"],
  ["contact", "Contact"],
] as const;
export type CleALaUne = (typeof COUVERTURES_A_LA_UNE)[number][0];

const IG_A_LA_UNE: readonly SpecVisuel[] = COUVERTURES_A_LA_UNE.map(([cle, mot]) => ({
  id: `a-la-une-${cle}`,
  nature: "a-la-une" as const,
  appareil: "les-deux" as const,
  libelle: `Couverture « À la une » : ${mot}`,
  usage: `La couverture ronde de votre story « ${mot} », à la une de votre profil.`,
  largeur: 1080,
  hauteur: 1920,
  zoneUtile: rect(0, 250, 1080, 1420),
  recadrages: [
    {
      appareil: "telephone" as const,
      visible: IG_CERCLE,
      masquees: [],
      largeurAffichee: 80,
      forme: "cercle" as const,
    },
    {
      appareil: "ordinateur" as const,
      visible: IG_CERCLE,
      masquees: [],
      largeurAffichee: 90,
      forme: "cercle" as const,
    },
  ],
  repere: "logo" as const,
  texteSurImage: true,
  format: "png" as const,
  octetsMax: 8 * Mo,
  nomFichier: nom(`instagram-a-la-une-${cle}`),
  gabarit: `instagram-a-la-une-${cle}` as const,
}));

// ── TikTok (pas de bannière : publication épinglée, plan E2) ──────────────────────────────────
const TT_GRILLE = rect(0, 240, 1080, 1440);
/** Hauteur 13–78 % (250–1497), 12 % de marge de chaque côté (x 130–950) : rien dessous ni à droite. */
export const ZONE_TIKTOK = rect(130, 250, 820, 1247);
const TT_PUBLICATION: SpecVisuel = {
  id: "publication-epinglee",
  nature: "publication-epinglee",
  appareil: "les-deux",
  libelle: "Publication de présentation à épingler",
  usage:
    "Une publication en mode photo à épingler sur votre profil : elle joue le rôle de bannière.",
  largeur: 1080,
  hauteur: 1920,
  zoneUtile: ZONE_TIKTOK,
  zonesSures: [ZONE_TIKTOK],
  recadrages: [
    {
      appareil: "telephone",
      visible: TT_GRILLE,
      // Interface : haut ≈ 13 % (250), bas ≈ 22 % (1498–1920), droite ≈ 12 % (950–1080).
      masquees: [rect(0, 0, 1080, 250), rect(0, 1498, 1080, 422), rect(950, 0, 130, 1920)],
      largeurAffichee: 390,
      forme: "rectangle",
    },
    {
      appareil: "ordinateur",
      visible: TT_GRILLE,
      masquees: [],
      largeurAffichee: 600,
      forme: "rectangle",
    },
  ],
  repere: "logo",
  texteSurImage: true,
  format: "png",
  octetsMax: 8 * Mo,
  nomFichier: nom("tiktok-publication-epinglee"),
  gabarit: "tiktok-publication",
};

// ── Google Business : les visuels de la FICHE OFFICIELLE d'Axion-IA.com (GOOGLE-BUSINESS-AUDIT) ─
// Aucune fiche Google au nom d'un collaborateur : ces trois visuels servent la fiche « Axion-IA.com », publiés par
// Axion-IA.com. Seul `gbp-photo` est montré à la personne (sa photo d'équipe, publiée avec son accord) ; les deux
// autres sont des visuels de la console. Aucun mot sur les photos ; le logo officiel est seul dans la case « logo ».
/** Plancher de Google : en dessous de 10 Ko, la photo est refusée. */
export const OCTETS_MIN_GOOGLE = 10 * 1024;

function gbp(
  id: string,
  libelle: string,
  usage: string,
  l: number,
  h: number,
  utile: Rect,
  recadrages: readonly Recadrage[],
  gabarit: SpecVisuel["gabarit"],
  extra: Partial<SpecVisuel>,
): SpecVisuel {
  return {
    id,
    nature: "photo-activite",
    appareil: "les-deux",
    libelle,
    usage,
    largeur: l,
    hauteur: h,
    zoneUtile: utile,
    recadrages,
    repere: "aucun",
    texteSurImage: false,
    format: "png",
    octetsMax: 5 * Mo,
    nomFichier: nom(`google-business-${id}`),
    gabarit,
    ...extra,
  };
}

const GBP_LOGO = gbp(
  "gbp-logo",
  "Logo de la fiche d'Axion-IA.com",
  "Le logo de la fiche Google d'Axion-IA.com (visuel de la console).",
  720,
  720,
  rect(0, 0, 720, 720),
  [
    {
      appareil: "telephone",
      visible: tout(720, 720),
      masquees: [],
      largeurAffichee: 80,
      forme: "cercle",
    },
    {
      appareil: "ordinateur",
      visible: tout(720, 720),
      masquees: [],
      largeurAffichee: 120,
      forme: "cercle",
    },
  ],
  "gbp-logo",
  { repere: "logo", texteSurImage: true, reserveConsole: true },
);
const GBP_COUVERTURE = gbp(
  "gbp-couverture",
  "Couverture proposée",
  "Une proposition de couverture pour la fiche d'Axion-IA.com (visuel de la console).",
  1024,
  576,
  rect(112, 56, 800, 464),
  [
    {
      appareil: "telephone",
      visible: rect(0, 32, 1024, 512),
      masquees: [],
      largeurAffichee: 360,
      forme: "rectangle",
    },
    {
      appareil: "ordinateur",
      visible: rect(80, 0, 864, 576),
      masquees: [],
      largeurAffichee: 560,
      forme: "rectangle",
    },
  ],
  "gbp-couverture",
  { reserveConsole: true },
);
const GBP_PHOTO = gbp(
  "gbp-photo",
  "Votre photo d'équipe",
  "Votre photo d'équipe, publiée par Axion-IA.com sur sa fiche, avec votre accord.",
  1200,
  900,
  rect(150, 0, 900, 900),
  [
    {
      appareil: "telephone",
      visible: tout(1200, 900),
      masquees: [],
      largeurAffichee: 360,
      forme: "rectangle",
    },
    {
      appareil: "ordinateur",
      visible: tout(1200, 900),
      masquees: [],
      largeurAffichee: 560,
      forme: "rectangle",
    },
  ],
  "gbp-photo",
  {},
);

/** Visuels PROPRES à chaque réseau (hors photo de profil, commune). */
export const VISUELS_PAR_RESEAU: Readonly<Record<CleReseau, readonly SpecVisuel[]>> = {
  facebook: [FACEBOOK],
  instagram: [IG_PUBLICATION, ...IG_A_LA_UNE],
  linkedin: [LINKEDIN],
  tiktok: [TT_PUBLICATION],
  "google-business": [GBP_LOGO, GBP_COUVERTURE, GBP_PHOTO],
};

/** Anciens liens et favoris : « réseau/ancien id » → nouvel id du même réseau. */
const ANCIENS_IDENTIFIANTS: Readonly<Record<string, string>> = {
  "facebook/banniere-ordinateur": "couverture",
  "facebook/banniere-telephone": "couverture",
  "linkedin/banniere-ordinateur": "banniere",
  "linkedin/banniere-telephone": "banniere",
};

/** Identifiant d'aujourd'hui pour un identifiant demandé : l'ancien est traduit, tout autre passe tel quel. */
export function idVisuelActuel(reseau: CleReseau, idDemande: string): string {
  return ANCIENS_IDENTIFIANTS[`${reseau}/${idDemande}`] ?? idDemande;
}

/** Cherche un visuel d'un réseau (photo de profil comprise) ; `null` si inconnu. */
export function specVisuel(reseau: CleReseau, idDemande: string): SpecVisuel | null {
  // Anciens identifiants (un fichier par appareil) : ils mènent au fichier unique d'aujourd'hui, sans 404.
  const id = idVisuelActuel(reseau, idDemande);
  // Google Business n'a pas de photo de profil : ses trois images sont ses seuls visuels.
  const communs = reseau === "google-business" ? [] : PHOTOS_PROFIL;
  return [...communs, ...VISUELS_PAR_RESEAU[reseau]].find((s) => s.id === id) ?? null;
}
