/**
 * Dimensions et zones de sécurité de tous les visuels du kit (plan, § 4). UN SEUL endroit : si un réseau
 * change ses formats, on corrige ici et nulle part ailleurs. Pixels du FICHIER, origine en haut à gauche.
 *
 * Les chiffres viennent de sources secondaires concordantes (fin 2026, plan § 12) : l'auditeur de chaque réseau
 * les vérifie dans l'application et note l'écart (plan, E7).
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

// ── 4.1 Photo de profil : commune aux 5 réseaux ────────────────────────────────────────────────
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
/** Tout repère tient dans le cercle de rayon 500 : on en garde le carré circonscrit comme zone utile. */
export const RAYON_UTILE_PROFIL = 500;
const ZONE_PROFIL = rect(40, 40, 1000, 1000);

export const PHOTO_PROFIL_LOGO: SpecVisuel = {
  id: "photo-profil-logo",
  nature: "photo-profil",
  appareil: "les-deux",
  libelle: "Photo de profil avec le logo",
  usage: "Votre photo de profil, avec le logo Axion-IA.com.",
  largeur: PROFIL,
  hauteur: PROFIL,
  zoneUtile: ZONE_PROFIL,
  recadrages: recadragesProfil,
  repere: "logo",
  texteSurImage: true,
  format: "png",
  octetsMax: 5 * Mo,
  nomFichier: nom("photo-profil-logo"),
  gabarit: "photo-profil-logo",
};

export const PHOTO_PROFIL_TEXTE: SpecVisuel = {
  ...PHOTO_PROFIL_LOGO,
  id: "photo-profil-texte",
  libelle: "Photo de profil avec le nom Axion-IA.com",
  usage: "Votre photo de profil, avec « Axion-IA.com » écrit : il se lit mieux en petit.",
  repere: "texte",
  nomFichier: nom("photo-profil-texte"),
  gabarit: "photo-profil-texte",
};

/** Visuels communs : servis sous chaque réseau (`<réseau>/photo-profil-logo`). */
export const PHOTOS_PROFIL: readonly SpecVisuel[] = [PHOTO_PROFIL_LOGO, PHOTO_PROFIL_TEXTE];

// ── 4.2 Facebook ───────────────────────────────────────────────────────────────────────────────
const FB_PHOTO = rect(0, 380, 420, 244);
const FB_ORDI: SpecVisuel = {
  id: "banniere-ordinateur",
  nature: "banniere",
  appareil: "ordinateur",
  libelle: "Bannière pour ordinateur",
  usage: "Votre photo de couverture Facebook, composée pour l'écran d'ordinateur.",
  largeur: 1640,
  hauteur: 624,
  zoneUtile: rect(430, 72, 900, 480),
  recadrages: [
    {
      appareil: "ordinateur",
      visible: tout(1640, 624),
      masquees: [FB_PHOTO],
      largeurAffichee: 820,
      forme: "rectangle",
    },
    {
      appareil: "telephone",
      visible: rect(265, 0, 1109, 624),
      masquees: [FB_PHOTO],
      largeurAffichee: 390,
      forme: "rectangle",
    },
  ],
  repere: "aucun",
  texteSurImage: true,
  format: "png",
  octetsMax: 8 * Mo,
  nomFichier: nom("facebook-banniere-ordinateur"),
  gabarit: "facebook-ordinateur",
};
const FB_TEL: SpecVisuel = {
  id: "banniere-telephone",
  nature: "banniere",
  appareil: "telephone",
  libelle: "Bannière pour téléphone",
  usage: "Votre photo de couverture Facebook, composée pour l'écran de téléphone.",
  largeur: 1640,
  hauteur: 924,
  zoneUtile: rect(430, 190, 910, 360),
  recadrages: [
    {
      appareil: "telephone",
      visible: tout(1640, 924),
      masquees: [rect(0, 640, 420, 284)],
      largeurAffichee: 390,
      forme: "rectangle",
    },
    {
      appareil: "ordinateur",
      visible: rect(0, 150, 1640, 624),
      masquees: [rect(0, 560, 420, 214)],
      largeurAffichee: 820,
      forme: "rectangle",
    },
  ],
  repere: "aucun",
  texteSurImage: true,
  format: "png",
  octetsMax: 8 * Mo,
  nomFichier: nom("facebook-banniere-telephone"),
  gabarit: "facebook-telephone",
};

// ── 4.3 LinkedIn ───────────────────────────────────────────────────────────────────────────────
const LI_PHOTO = rect(0, 170, 440, 226);
const LI_TEL_VISIBLE = rect(228, 0, 1128, 396);
const LI_ORDI: SpecVisuel = {
  id: "banniere-ordinateur",
  nature: "banniere",
  appareil: "ordinateur",
  libelle: "Bannière pour ordinateur",
  usage: "Votre image de fond LinkedIn, composée pour l'écran d'ordinateur.",
  largeur: 1584,
  hauteur: 396,
  zoneUtile: rect(470, 48, 1050, 300),
  // Composée pour l'ordinateur seulement : le téléphone rogne les bords et ne la verrait pas entière.
  recadrages: [
    {
      appareil: "ordinateur",
      visible: tout(1584, 396),
      masquees: [LI_PHOTO],
      largeurAffichee: 804,
      forme: "rectangle",
    },
  ],
  repere: "logo",
  texteSurImage: true,
  format: "png",
  octetsMax: 8 * Mo,
  nomFichier: nom("linkedin-banniere-ordinateur"),
  gabarit: "linkedin-ordinateur",
};
const LI_TEL: SpecVisuel = {
  id: "banniere-telephone",
  nature: "banniere",
  appareil: "telephone",
  libelle: "Bannière pour téléphone",
  usage: "Votre image de fond LinkedIn, composée pour l'application sur téléphone.",
  largeur: 1584,
  hauteur: 396,
  zoneUtile: rect(460, 48, 880, 300),
  recadrages: [
    {
      appareil: "telephone",
      visible: LI_TEL_VISIBLE,
      masquees: [LI_PHOTO],
      largeurAffichee: 390,
      forme: "rectangle",
    },
    {
      appareil: "ordinateur",
      visible: tout(1584, 396),
      masquees: [LI_PHOTO],
      largeurAffichee: 804,
      forme: "rectangle",
    },
  ],
  repere: "texte",
  texteSurImage: true,
  format: "png",
  octetsMax: 8 * Mo,
  nomFichier: nom("linkedin-banniere-telephone"),
  gabarit: "linkedin-telephone",
};

// ── 4.4 Instagram (pas de bannière : publication épinglée, plan E2) ───────────────────────────
const IG_PUBLICATION: SpecVisuel = {
  id: "publication-epinglee",
  nature: "publication-epinglee",
  appareil: "les-deux",
  libelle: "Publication de présentation à épingler",
  usage: "Une publication à épingler en haut de votre profil : elle joue le rôle de bannière.",
  largeur: 1080,
  hauteur: 1440,
  zoneUtile: rect(80, 96, 920, 1248),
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
const IG_A_LA_UNE: SpecVisuel = {
  id: "a-la-une",
  nature: "a-la-une",
  appareil: "les-deux",
  libelle: "Couverture « À la une »",
  usage: "La couverture ronde de votre story « Moi », à la une de votre profil.",
  largeur: 1080,
  hauteur: 1920,
  zoneUtile: rect(240, 660, 600, 600),
  recadrages: [
    {
      appareil: "telephone",
      visible: IG_CERCLE,
      masquees: [],
      largeurAffichee: 80,
      forme: "cercle",
    },
    {
      appareil: "ordinateur",
      visible: IG_CERCLE,
      masquees: [],
      largeurAffichee: 90,
      forme: "cercle",
    },
  ],
  repere: "aucun",
  texteSurImage: true,
  format: "png",
  octetsMax: 8 * Mo,
  nomFichier: nom("instagram-a-la-une"),
  gabarit: "instagram-a-la-une",
};

// ── 4.5 TikTok (pas de bannière : publication épinglée, plan E2) ──────────────────────────────
const TT_GRILLE = rect(0, 240, 1080, 1440);
const TT_PUBLICATION: SpecVisuel = {
  id: "publication-epinglee",
  nature: "publication-epinglee",
  appareil: "les-deux",
  libelle: "Publication de présentation à épingler",
  usage:
    "Une publication en mode photo à épingler sur votre profil : elle joue le rôle de bannière.",
  largeur: 1080,
  hauteur: 1920,
  zoneUtile: rect(60, 250, 870, 1270),
  recadrages: [
    {
      appareil: "telephone",
      visible: TT_GRILLE,
      // Interface : haut 150, bas 400, droite 150 (charte § 13.5).
      masquees: [rect(0, 0, 1080, 150), rect(0, 1520, 1080, 400), rect(930, 0, 150, 1920)],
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

// ── 4.6 Google Business Profile : aucune image ne porte de texte (règle Google) ───────────────
function gbp(
  id: string,
  libelle: string,
  usage: string,
  l: number,
  h: number,
  utile: Rect,
  nature: SpecVisuel["nature"],
  gabarit: SpecVisuel["gabarit"],
): SpecVisuel {
  return {
    id,
    nature,
    appareil: "les-deux",
    libelle,
    usage,
    largeur: l,
    hauteur: h,
    zoneUtile: utile,
    recadrages: [
      {
        appareil: "telephone",
        visible: tout(l, h),
        masquees: [],
        largeurAffichee: 360,
        forme: "rectangle",
      },
      {
        appareil: "ordinateur",
        visible: tout(l, h),
        masquees: [],
        largeurAffichee: 560,
        forme: "rectangle",
      },
    ],
    repere: "aucun",
    texteSurImage: false,
    format: "png",
    octetsMax: 5 * Mo,
    nomFichier: nom(`google-business-${id}`),
    gabarit,
  };
}
/** Plancher de Google : en dessous de 10 Ko, la photo est refusée. */
export const OCTETS_MIN_GOOGLE = 10 * 1024;

const GBP_LOGO = gbp(
  "gbp-logo",
  "Logo (photo carrée)",
  "Le « logo » de votre fiche : votre photo, en carré.",
  720,
  720,
  tout(720, 720),
  "photo-activite",
  "gbp-logo",
);
const GBP_COUVERTURE = gbp(
  "gbp-couverture",
  "Couverture",
  "La photo de couverture de votre fiche.",
  1080,
  608,
  rect(120, 60, 840, 488),
  "photo-activite",
  "gbp-couverture",
);
const GBP_PHOTO = gbp(
  "gbp-photo",
  "Photo",
  "Une photo de plus pour votre fiche.",
  1200,
  900,
  rect(60, 60, 1080, 780),
  "photo-activite",
  "gbp-photo",
);

/** Visuels PROPRES à chaque réseau (hors photo de profil, commune). Chaque développeur n'en lit que sa ligne. */
export const VISUELS_PAR_RESEAU: Readonly<Record<CleReseau, readonly SpecVisuel[]>> = {
  facebook: [FB_ORDI, FB_TEL],
  instagram: [IG_PUBLICATION, IG_A_LA_UNE],
  linkedin: [LI_ORDI, LI_TEL],
  tiktok: [TT_PUBLICATION],
  "google-business": [GBP_LOGO, GBP_COUVERTURE, GBP_PHOTO],
};

/** Cherche un visuel d'un réseau (photo de profil comprise) ; `null` si inconnu. */
export function specVisuel(reseau: CleReseau, id: string): SpecVisuel | null {
  // Google Business n'a pas de photo de profil : ses trois images sont ses seuls visuels.
  const communs = reseau === "google-business" ? [] : PHOTOS_PROFIL;
  return [...communs, ...VISUELS_PAR_RESEAU[reseau]].find((s) => s.id === id) ?? null;
}
