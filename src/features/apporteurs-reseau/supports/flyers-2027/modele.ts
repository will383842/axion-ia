/**
 * Les flyers 2027 à remettre à un dirigeant : liste, champs nominatifs et cotes. PUR : ni base, ni fichier.
 * Les fonds sont fabriqués par `scripts/apporteurs/fonds-flyers-2027.mjs` (`private/flyers-2027/` ; les
 * aperçus des flyers sans prix dans `public/images/apporteurs/flyers-2027/`).
 * Aucun texte du flyer ne dit que le QR rattache un prospect à la personne.
 */

export interface ChampTexte {
  /** Départ et ligne de base (mm, depuis le coin de la page avec fond perdu). */
  readonly x: number;
  readonly base: number;
  readonly corpsPt: number;
  readonly graisse: 700 | 800;
  readonly lettrageEm: number;
  /** Largeur permise (mm) : au-delà, le corps est réduit. */
  readonly largeur: number;
}

/** La page d'un document et la place de ses champs (mm). */
export interface Gabarit {
  /** Page fabriquée, fond perdu compris. */
  readonly page: { readonly largeur: number; readonly hauteur: number; readonly fondPerdu: number };
  /** Fond perdu gardé dans le fichier « imprimeur » (mm par côté) : celui du gabarit de Vistaprint, lu le 31/12/2026. */
  readonly fondPerduImprimeur: number;
  /** Les deux faces, dans l'ordre du PDF. Leur nom est celui du fond. */
  readonly faces: readonly [FaceFlyer, FaceFlyer];
  /** La face qui porte le nom, le téléphone et le QR. */
  readonly faceChamps: FaceFlyer;
  /** La zone redessinée autour des champs : un calque de la page entière ajoutait une page au PDF. */
  readonly zone: { readonly x: number; readonly y: number; readonly l: number; readonly h: number };
  readonly champs: {
    readonly nom: ChampTexte;
    readonly telephone: ChampTexte;
    readonly qr: { readonly x: number; readonly haut: number; readonly cote: number };
  };
}

export interface Flyer2027 {
  readonly gabarit: Gabarit;
  readonly cle: string;
  readonly titre: string;
  readonly phrase: string;
  /** Le flyer imprime un prix : ni listé ni servi tant que `APPORTEUR_FLYERS_PRIX_ENABLED` est éteint. */
  readonly montrePrix: boolean;
}

/** La page fabriquée : A4 et 3 mm de fond perdu sur chaque côté (mm). */
export const PAGE_FLYER = { largeur: 216, hauteur: 303, fondPerdu: 3 } as const;

/**
 * Cotes du verso (mm, depuis le coin de la page avec fond perdu), mesurées sur la livraison acceptée le 29/12 : les
 * flyers ont le même bas de page (fond brique, texte blanc). `base` est la ligne de base du texte.
 */
export const CHAMPS = {
  /** `largeur` (mm) : à droite commence « Visez ce code avec votre téléphone ». */
  nom: { x: 16, base: 252.3, corpsPt: 14, graisse: 700, lettrageEm: 0, largeur: 115 },
  telephone: { x: 16, base: 262.55, corpsPt: 27, graisse: 800, lettrageEm: -0.01, largeur: 115 },
  qr: { x: 171, haut: 237, cote: 27 },
} as const satisfies Gabarit["champs"];

const A4: Gabarit = {
  page: PAGE_FLYER,
  // Flyer A4 non plié : fichier de 213 × 300 mm.
  fondPerduImprimeur: 1.5,
  faces: ["recto", "verso"],
  faceChamps: "verso",
  zone: { x: 12, y: 234, l: 190, h: 34 },
  champs: CHAMPS,
};

/** Le dos « Toutes nos formations » : la liste tient toute la page, le bas est 7 mm plus bas. */
const A4_FORMATIONS: Gabarit = {
  ...A4,
  zone: { x: 12, y: 241, l: 190, h: 34 },
  champs: {
    nom: { ...CHAMPS.nom, base: 259.3 },
    telephone: { ...CHAMPS.telephone, base: 269.55 },
    qr: { ...CHAMPS.qr, haut: 244 },
  },
};

/** Le dépliant : une A4 pliée en deux. À l'extérieur, le dos est la moitié gauche, la couverture la droite. */
const A4_PLIE: Gabarit = {
  page: { largeur: 303, hauteur: 216, fondPerdu: 3 },
  // Flyer A5 à deux volets : fichier de 303 × 216 mm à plat.
  fondPerduImprimeur: 3,
  faces: ["exterieur", "interieur"],
  faceChamps: "exterieur",
  zone: { x: 12, y: 108, l: 132, h: 34 },
  champs: {
    nom: { ...CHAMPS.nom, x: 15, base: 125.2, largeur: 82 },
    telephone: { ...CHAMPS.telephone, x: 15, base: 136.5, largeur: 82 },
    qr: { x: 106, haut: 111, cote: 30 },
  },
};

export const FLYERS_2027: readonly Flyer2027[] = [
  {
    cle: "journee-ia",
    gabarit: A4,
    titre: "La Journée IA",
    phrase: "Pour présenter la Journée IA.",
    montrePrix: true,
  },
  {
    cle: "formations",
    gabarit: A4_FORMATIONS,
    titre: "Formations IA en entreprise",
    phrase: "Pour une équipe à former sur son travail de tous les jours.",
    montrePrix: false,
  },
  {
    cle: "automatisations",
    gabarit: A4,
    titre: "Automatisations",
    phrase: "Pour une entreprise aux tâches répétitives, service par service.",
    montrePrix: false,
  },
  {
    cle: "global",
    gabarit: A4,
    titre: "Toutes nos offres",
    phrase: "Pour quelqu’un qui ne sait pas par où commencer.",
    montrePrix: true,
  },
  {
    cle: "ce-que-l-ia-apporte",
    gabarit: A4,
    titre: "Ce que l’IA apporte",
    phrase: "Pour un dirigeant qui se demande encore à quoi l’IA peut lui servir.",
    montrePrix: false,
  },
  {
    cle: "audit",
    gabarit: A4,
    titre: "L’audit IA approfondi",
    phrase: "Pour une entreprise qui veut examiner un ou plusieurs services.",
    montrePrix: false,
  },
  {
    cle: "dirigeants",
    gabarit: A4,
    titre: "Dirigeants : tête-à-tête et conférences",
    phrase: "Pour un dirigeant qui veut avancer avec un expert.",
    montrePrix: false,
  },
  {
    cle: "loi-ia",
    gabarit: A4,
    titre: "La loi européenne sur l’IA",
    phrase: "Pour quelqu’un qui se demande ce que la loi change pour lui.",
    montrePrix: false,
  },
  {
    cle: "prochaine-etape",
    gabarit: A4,
    titre: "La prochaine étape",
    phrase: "À laisser après un échange, avec la suite à noter dessus.",
    montrePrix: false,
  },
];

/**
 * Le dépliant n'est pas dans le mur des fiches : il se prend dans « Mon kit à imprimer ». Il imprime des prix.
 */
export const DEPLIANT: Flyer2027 = {
  cle: "depliant",
  gabarit: A4_PLIE,
  titre: "Le dépliant",
  phrase: "Pour une première rencontre.",
  montrePrix: true,
};

/** `avecPrix` : le réglage des flyers à prix est allumé. */
export const flyersVisibles = (avecPrix: boolean): readonly Flyer2027[] =>
  FLYERS_2027.filter((f) => avecPrix || !f.montrePrix);

/** `null` : clé inconnue ou flyer caché. */
export const flyerVisible = (cle: string, avecPrix: boolean): Flyer2027 | null =>
  flyersVisibles(avecPrix).find((f) => f.cle === cle) ?? null;

/** « bureau » : A4 exact ; « imprimeur » : fond perdu compris. */
export type SortieFlyer = "bureau" | "imprimeur";

export type FaceFlyer = "recto" | "verso" | "exterieur" | "interieur";
export const APERCUS_PUBLICS = "/images/apporteurs/flyers-2027";
/** Sous la racine de l'application : les fonds des PDF et les aperçus des flyers à prix, jamais servis seuls. */
export const DOSSIER_PRIVE = "private/flyers-2027";

/** « 06 12 34 56 78 » même pour un numéro saisi en +33 ; un numéro étranger reste tel quel. Vide : `null`. */
export function telephoneFlyer(brut: string | null | undefined): string | null {
  const t = (brut ?? "").replace(/[\s.\-()]/g, "");
  if (!t) return null;
  const france = /^(?:\+33|0033)0?(\d{9})$/.exec(t);
  const chiffres = france ? `0${france[1]}` : t;
  if (/^0\d{9}$/.test(chiffres)) return chiffres.replace(/(\d{2})(?=\d)/g, "$1 ");
  return (brut ?? "").replace(/\s+/g, " ").trim();
}

export const nomFlyer = (prenom: string, nom: string): string =>
  `${prenom} ${nom}`.replace(/\s+/g, " ").trim();

export interface ModeleFlyer {
  readonly nom: string;
  readonly telephone: string;
  readonly urlQr: string;
}
