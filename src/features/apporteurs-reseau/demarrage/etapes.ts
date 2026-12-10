// « Bien démarrer » (lot DS-16) : la liste FERMÉE des 9 étapes et le calcul du parcours. Module PUR (ni base,
// ni React) : testable sans rien simuler. Les étapes `photo` et `page` se LISENT (jamais stockées) ; les sept
// autres se cochent à la main (table `apporteur_demarrage_etapes`). « Déclarer ma première entreprise » est
// une carte à part, HORS du parcours. Tous les textes sont ceux de la maquette E-19 ; les liens officiels
// portent « Dernière vérification : <mois année> » (`VERIFIE_LE`) : à relire quand un réseau change ses écrans.

export const CLES_ETAPES = [
  "photo",
  "page",
  "carte",
  "fiches",
  "linkedin",
  "facebook",
  "google_business",
  "instagram",
  "tiktok",
] as const;
export type CleEtapeDemarrage = (typeof CLES_ETAPES)[number];

/** Les valeurs posées en base (`etat`) ; « Pas encore » n'est PAS une valeur : c'est l'absence de ligne. */
export type ChoixEtape = "fait" | "deja" | "pas_pour_moi";
export const CHOIX_ETAPE: readonly ChoixEtape[] = ["fait", "deja", "pas_pour_moi"];

/** Clé de la ligne « parcours rangé » (CHECK en base : `etat` vaut alors forcément `fait`). */
export const CLE_PARCOURS_RANGE = "parcours_range";

export const VERIFIE_LE = "décembre 2026";

export type Accord = "m" | "f";

export interface TexteACopier {
  readonly etiquette: string;
  readonly texte: (accord: Accord) => string;
}

export interface DefEtape {
  readonly cle: CleEtapeDemarrage;
  readonly titre: string;
  /** Pourquoi, en une ligne. */
  readonly pourquoi: string;
  /** Étape lue ailleurs (jamais stockée) : elle se coche toute seule et ne se décoche pas à la main. */
  readonly automatique: boolean;
  /** Les cases proposées en plus de « Pas encore ». Vide pour une étape automatique. */
  readonly choix: readonly ChoixEtape[];
  /** « J'en ai déjà un » ou « J'en ai déjà une » : l'accord suit le nom de l'étape. */
  readonly libelleDeja: string;
  readonly pas: readonly string[];
  /** Image du kit : l'étape est un réseau avec « Vos images prêtes » (seulement si le kit est allumé). */
  readonly reseau: boolean;
  readonly texteACopier?: TexteACopier;
  readonly lienOfficiel?: { readonly libelle: string; readonly href: string };
  /** Mention sous les pas (ex. page entreprise facultative). */
  readonly note?: string;
  /** Chemin sous la base de l'espace, du bouton principal de l'étape. */
  readonly ouvre: { readonly libelle: string; readonly chemin: string };
}

const collab = (a: Accord): string => (a === "f" ? "Collaboratrice" : "Collaborateur");
const AVEC_CHOIX: readonly ChoixEtape[] = ["fait", "deja", "pas_pour_moi"];

export const ETAPES: readonly DefEtape[] = [
  {
    cle: "photo",
    titre: "Ma photo et mon profil",
    pourquoi: "Toutes vos images de réseaux sont faites à partir d'elle.",
    automatique: true,
    choix: [],
    libelleDeja: "",
    pas: [],
    reseau: false,
    ouvre: { libelle: "Changer ma photo", chemin: "/ma-page" },
  },
  {
    cle: "page",
    titre: "Ma page web",
    pourquoi: "Un lien à donner : vos clients voient qui vous êtes.",
    automatique: true,
    choix: [],
    libelleDeja: "",
    pas: [],
    reseau: false,
    ouvre: { libelle: "Ma page web", chemin: "/ma-page" },
  },
  {
    cle: "carte",
    titre: "Ma carte de visite",
    pourquoi: "La laisser à chaque rencontre.",
    automatique: false,
    choix: ["fait", "deja"],
    libelleDeja: "J'en ai déjà une",
    pas: [
      "Ouvrez l'aperçu de votre carte.",
      "Téléchargez le PDF, recto et verso.",
      "Envoyez-le à un imprimeur, en ligne ou près de chez vous.",
      "Format 85 × 55 mm, fond perdu de 3 mm : tout est déjà dans le PDF.",
    ],
    reseau: false,
    ouvre: { libelle: "Télécharger ma carte", chemin: "/supports" },
  },
  {
    cle: "fiches",
    titre: "Mes premières fiches imprimées",
    pourquoi: "Avoir la fiche Journée IA sur soi.",
    automatique: false,
    choix: ["fait"],
    libelleDeja: "",
    pas: [
      "Choisissez la fiche Journée IA.",
      "Imprimez-la en A4.",
      "Gardez-en quelques-unes sur vous.",
    ],
    reseau: false,
    ouvre: { libelle: "Imprimer la fiche Journée IA", chemin: "/supports/fiche/journee-ia/pdf" },
  },
  {
    cle: "linkedin",
    titre: "LinkedIn : mon profil à jour",
    pourquoi: "Les dirigeants y regardent qui vous êtes.",
    automatique: false,
    choix: AVEC_CHOIX,
    libelleDeja: "J'en ai déjà un",
    pas: [
      "Ouvrez votre profil LinkedIn.",
      "Touchez l'appareil photo sur la photo, puis sur la bannière.",
      "Importez l'image téléchargée ci-dessous et ajustez-la.",
      "Enregistrez, puis collez le titre proposé.",
    ],
    reseau: true,
    note: "Une page entreprise est facultative, à votre propre nom d'activité.",
    texteACopier: {
      etiquette: "Titre proposé",
      texte: (a) => `${collab(a)} Axion-IA.com · J'aide les dirigeants à comprendre l'IA`,
    },
    lienOfficiel: {
      libelle: "Ouvrir l'aide de LinkedIn",
      href: "https://www.linkedin.com/help/linkedin/answer/a564281",
    },
    ouvre: { libelle: "Mes images pour LinkedIn", chemin: "/supports/kit-reseaux" },
  },
  {
    cle: "facebook",
    titre: "Ma page Facebook pro",
    pourquoi: "Être trouvé près de chez vous.",
    automatique: false,
    choix: AVEC_CHOIX,
    libelleDeja: "J'en ai déjà une",
    pas: [
      "Connectez-vous avec votre compte personnel.",
      "Menu, Pages, Créer une Page : nom, catégorie, présentation.",
      "Ajoutez la photo de profil et la couverture téléchargées ci-dessous.",
      "Renseignez vos coordonnées, puis basculez sur la Page pour publier.",
    ],
    reseau: true,
    texteACopier: {
      etiquette: "Présentation proposée",
      texte: (a) => `${collab(a)} Axion-IA.com. Journées IA pour les entreprises.`,
    },
    lienOfficiel: {
      libelle: "Ouvrir l'aide de Facebook",
      href: "https://www.facebook.com/help/104002523024878",
    },
    ouvre: { libelle: "Mes images pour Facebook", chemin: "/supports/kit-reseaux" },
  },
  {
    cle: "google_business",
    titre: "Ma fiche Google Business Profile",
    pourquoi: "Apparaître sur Google Maps, si vous y avez droit.",
    automatique: false,
    choix: AVEC_CHOIX,
    libelleDeja: "J'en ai déjà une",
    pas: [
      "Ouvrez business.google.com/add.",
      "Saisissez le nom réel de votre activité, sans « Axion-IA.com ».",
      "Choisissez la catégorie. Cochez « Je me déplace chez mes clients » : votre adresse reste masquée.",
      "Ajoutez téléphone et site, puis validez (téléphone, SMS, e-mail, vidéo ou courrier : le code du courrier expire en 30 jours).",
      "Ajoutez le logo et la couverture téléchargés ci-dessous.",
    ],
    reseau: true,
    note: "Google n'accepte une fiche que pour une vraie activité, à son nom réel. Le nom de la fiche est celui de votre activité, jamais « Axion-IA.com ».",
    texteACopier: {
      etiquette: "Description proposée",
      texte: () => "Accompagnement des entreprises dans la prise en main de l'IA, en Journées IA.",
    },
    lienOfficiel: {
      libelle: "Ouvrir l'aide de Google",
      href: "https://support.google.com/business/answer/2911778",
    },
    ouvre: { libelle: "Mes images pour Google", chemin: "/supports/kit-reseaux" },
  },
  {
    cle: "instagram",
    titre: "Mon compte Instagram pro",
    pourquoi: "Montrer votre activité en images.",
    automatique: false,
    choix: AVEC_CHOIX,
    libelleDeja: "J'en ai déjà un",
    pas: [
      "Profil, menu, Paramètres et activité.",
      "Type de compte et outils : Passer à un compte professionnel.",
      "Choisissez la catégorie, puis Créateur ou Entreprise.",
      "Ajoutez la photo de profil et la bio proposée.",
    ],
    reseau: true,
    texteACopier: {
      etiquette: "Bio proposée",
      texte: (a) => `${collab(a)} Axion-IA.com · L'IA expliquée simplement`,
    },
    lienOfficiel: {
      libelle: "Ouvrir l'aide d'Instagram",
      href: "https://help.instagram.com/502981923235522",
    },
    ouvre: { libelle: "Mes images pour Instagram", chemin: "/supports/kit-reseaux" },
  },
  {
    cle: "tiktok",
    titre: "Mon compte TikTok",
    pourquoi: "Courtes vidéos, si vous aimez ce format.",
    automatique: false,
    choix: AVEC_CHOIX,
    libelleDeja: "J'en ai déjà un",
    pas: [
      "Profil, menu, Paramètres et confidentialité, puis Compte.",
      "Touchez Passer à un compte Entreprise.",
      "Touchez Suivant à chaque écran, puis choisissez la catégorie.",
      "Terminez : c'est gratuit, réversible, et le compte reste public.",
    ],
    reseau: true,
    texteACopier: {
      etiquette: "Bio proposée",
      texte: (a) => `${collab(a)} Axion-IA.com · L'IA expliquée simplement`,
    },
    lienOfficiel: {
      libelle: "Ouvrir l'aide de TikTok",
      href: "https://ads.tiktok.com/help/article/switch-to-tiktok-business-account",
    },
    ouvre: { libelle: "Mes images pour TikTok", chemin: "/supports/kit-reseaux" },
  },
];

export function defEtape(cle: string): DefEtape | null {
  return ETAPES.find((e) => e.cle === cle) ?? null;
}

/** Vrai si `choix` est une case que cette étape propose (jamais pour une étape automatique). */
export function choixPermis(cle: string, choix: string): choix is ChoixEtape {
  const d = defEtape(cle);
  return d !== null && !d.automatique && (d.choix as readonly string[]).includes(choix);
}

// ─── Le calcul du parcours : fonction pure ────────────────────────────────────────────────────

export type EtatLigne = "fait" | "pas_encore" | "deja" | "pas_pour_moi";

/** Ce que la lecture rend : les cases posées à la main + trois étapes lues, jamais stockées. */
export interface EntreesParcours {
  readonly cases: Readonly<Partial<Record<CleEtapeDemarrage, ChoixEtape>>>;
  readonly photoFaite: boolean;
  readonly pageFaite: boolean;
  readonly range: boolean;
}

export interface LigneParcours {
  readonly def: DefEtape;
  readonly etat: EtatLigne;
  /** Compte dans le total (tout sauf « Pas pour moi »). */
  readonly compte: boolean;
  /** Compte dans les étapes faites (« Fait » et « J'en ai déjà un » comptent comme faits). */
  readonly faite: boolean;
}

export interface Parcours {
  readonly lignes: readonly LigneParcours[];
  readonly faites: number;
  /** N : 9 moins les « Pas pour moi ». */
  readonly total: number;
  readonly prochaine: DefEtape | null;
  readonly toutFait: boolean;
  readonly range: boolean;
}

export function calculerParcours(e: EntreesParcours): Parcours {
  const lignes = ETAPES.map((def): LigneParcours => {
    let etat: EtatLigne;
    if (def.cle === "photo") etat = e.photoFaite ? "fait" : "pas_encore";
    else if (def.cle === "page") etat = e.pageFaite ? "fait" : "pas_encore";
    else etat = e.cases[def.cle] ?? "pas_encore";
    return {
      def,
      etat,
      compte: etat !== "pas_pour_moi",
      faite: etat === "fait" || etat === "deja",
    };
  });
  const comptees = lignes.filter((l) => l.compte);
  const faites = comptees.filter((l) => l.faite).length;
  const prochaine = comptees.find((l) => !l.faite)?.def ?? null;
  return {
    lignes,
    faites,
    total: comptees.length,
    prochaine,
    toutFait: prochaine === null,
    range: e.range,
  };
}
