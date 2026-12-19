/**
 * Le catalogue des supports de l'espace apporteur : PUR (aucune base, aucun rendu). La route PDF n'exécute que
 * les fiches de cette liste blanche, allumées une à une par `valideeParWill`.
 */
export type CategorieSupport =
  "Me présenter" | "Parler d'un sujet" | "Après un échange" | "Pour moi";

/** Les familles visibles de « Mes supports », dans l'ordre d'affichage. */
export const FAMILLES_SUPPORTS = [
  "Me présenter",
  "Parler d'un sujet",
  "Après un échange",
  "Pour moi",
] as const satisfies readonly CategorieSupport[];

export interface SupportCatalogue {
  /** Clé d'URL : `supports/fiche/<cle>/pdf`. */
  cle: string;
  id: string;
  categorie: CategorieSupport;
  titre: string;
  motsCles: readonly string[];
  publics: readonly string[];
  format: "A4" | "A5";
  /** Nombre de pages du PDF (défaut : 1). L'affiche Journée IA est un recto-verso : 2. */
  pages?: 1 | 2;
  /** Pour qui : `client` (remise à un client) ou `apporteur` (pour lui seul, jamais remise). */
  audience: "client" | "apporteur";
  /** Sorties servies : « bureau » seul pour un document qui ne va pas chez l'imprimeur (S11, S17). */
  sorties: readonly ("bureau" | "imprimeur")[];
  /** « Pour qui », une ligne, même format partout : la carte du hub « Mes supports » la montre toujours. */
  pourQui: string;
  /** « Quand l'utiliser », une phrase, même format partout : la carte du hub la montre toujours. */
  quand: string;
  /** Texte validé par Will : tant que c'est `false`, la route répond 404. */
  valideeParWill: boolean;
}

/** La clé de l'affiche Journée IA (S03) : la seule fiche derrière l'interrupteur `equipe.apporteur_affiche_journee_ia`. */
export const CLE_AFFICHE_JOURNEE_IA = "journee-ia";

/** La clé de la fiche « Transformer votre structure avec l'IA » (S12) : une page A4, apporteur ou client. */
export const CLE_FICHE_TRANSFORMER_STRUCTURE = "transformer-structure";

export const CATALOGUE_FICHES: readonly SupportCatalogue[] = [
  {
    cle: CLE_AFFICHE_JOURNEE_IA,
    id: "S03",
    categorie: "Parler d'un sujet",
    titre: "La Journée IA : l'affiche à mon nom",
    motsCles: ["journée", "affiche", "audit", "formation", "10 000", "remboursée", "prix"],
    publics: ["Entreprises", "Associations", "Collectivités"],
    // Recto + verso A4, remplie seule au nom de l'apporteur (nom, photo, téléphone, QR de sa page). Elle REMPLACE
    // toute autre fiche Journée IA (décision de Will, 10/12/2026). Servie seulement si l'interrupteur
    // `equipe.apporteur_affiche_journee_ia` est allumé (route et hub) : c'est un interrupteur EN BASE (site_settings),
    // jamais changé par le code.
    format: "A4",
    pages: 2,
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    pourQui: "Entreprises, associations, collectivités",
    quand: "L'entreprise veut commencer concrètement, en une journée.",
    valideeParWill: true,
  },
  {
    cle: CLE_FICHE_TRANSFORMER_STRUCTURE,
    id: "S12",
    categorie: "Parler d'un sujet",
    titre: "Transformer votre structure avec l'IA",
    motsCles: [
      "transformation",
      "fonctionnement",
      "temps",
      "heures",
      "automatisation",
      "intégration",
      "assistant",
      "association",
      "fédération",
      "collectivité",
    ],
    publics: ["TPE", "PME", "ETI", "Associations", "Fédérations", "Collectivités"],
    // Une page A4 : version au nom de l'apporteur (route PDF) ou version client sans apporteur (pièce jointe).
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    pourQui: "Toute structure : entreprise, association, fédération, collectivité",
    quand: "Le dirigeant veut savoir ce que l'IA change chez lui, en temps et en euros.",
    valideeParWill: true,
  },
  {
    cle: "services",
    id: "S02",
    categorie: "Me présenter",
    titre: "Axion-IA.com : tous nos services en une page",
    motsCles: ["services", "audit", "formation", "mise en place", "dirigeants", "diagnostic"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    pourQui: "Toute entreprise",
    quand: "Premier contact, quand le besoin est encore flou.",
    valideeParWill: true,
  },
  {
    cle: "formation",
    id: "S05",
    categorie: "Parler d'un sujet",
    titre: "Former vos équipes à l'IA",
    motsCles: ["formation", "équipes", "métier", "secteur", "attestation"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    pourQui: "Dirigeants et responsables d'équipe",
    quand: "Le sujet de la conversation est la formation des équipes.",
    valideeParWill: true,
  },
  {
    cle: "audit",
    id: "S06",
    categorie: "Parler d'un sujet",
    titre: "L'audit IA",
    motsCles: ["audit", "gains", "rapport", "diagnostic"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    pourQui: "Dirigeants de TPE, PME et ETI",
    quand: "L'entreprise veut savoir où l'IA lui rapporte.",
    valideeParWill: true,
  },
  {
    cle: "dirigeants",
    id: "S08",
    categorie: "Parler d'un sujet",
    titre: "Dirigeants : accompagnement et conférences",
    motsCles: ["dirigeants", "accompagnement", "conférence", "coaching", "tête-à-tête"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    pourQui: "Dirigeants de TPE, PME et ETI",
    quand: "Le dirigeant veut un tête-à-tête ou une conférence.",
    valideeParWill: true,
  },
  {
    cle: "aide-memoire",
    id: "S11",
    categorie: "Pour moi",
    titre: "Mon aide-mémoire",
    motsCles: ["aide-mémoire", "déclarer", "SIRET", "rendez-vous", "phrase"],
    publics: ["Apporteur"],
    format: "A4",
    audience: "apporteur",
    sorties: ["bureau"],
    pourQui: "Vous seul",
    quand: "Avant un rendez-vous, ou quand vous hésitez sur un mot.",
    valideeParWill: true,
  },
  {
    cle: "mise-en-place",
    id: "S07",
    categorie: "Parler d'un sujet",
    titre: "Mettre l'IA au travail",
    motsCles: [
      "mise en place",
      "assistant",
      "site web",
      "chatbot",
      "boutique en ligne",
      "pilote",
      "logiciels",
      "documents",
      "maintenance",
    ],
    publics: ["PME", "ETI", "grand programme"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    pourQui: "PME, ETI et grands programmes",
    quand: "L'entreprise veut des tâches faites par l'IA, ou un assistant sur son site.",
    valideeParWill: true,
  },
  {
    cle: "prochaine-etape",
    id: "S10",
    categorie: "Après un échange",
    titre: "La prochaine étape, après un échange",
    motsCles: ["merci", "diagnostic", "rendez-vous", "après un échange", "pack de départ"],
    publics: ["TPE", "PME", "ETI"],
    format: "A5",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    pourQui: "La personne que vous venez de rencontrer",
    quand: "À la fin d'un échange, à lui laisser en main propre.",
    valideeParWill: true,
  },
  {
    cle: "loi-ia",
    id: "S04",
    categorie: "Parler d'un sujet",
    titre: "La loi européenne sur l'IA",
    motsCles: ["loi", "règlement", "IA Act", "ChatGPT", "conformité", "formation"],
    publics: ["TPE", "PME", "ETI"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    // Allumée par Will (14/12/2026) : `valideeParWill: true`, plus aucun drapeau de code. Information générale, pas un conseil
    // juridique (VERIFICATION-LOI-IA.md). Seul le drapeau global des fiches (`APPORTEUR_SUPPORTS_FICHES_ENABLED`) la masque.
    pourQui: "Dirigeants de TPE, PME et ETI",
    quand: "Le dirigeant s'interroge sur la loi européenne sur l'IA.",
    valideeParWill: true,
  },
  {
    cle: "paiement",
    id: "S17",
    categorie: "Pour moi",
    titre: "Comment je suis payé",
    motsCles: ["paiement", "commission", "autofacture", "virement", "TVA", "facture"],
    publics: [],
    format: "A4",
    audience: "apporteur",
    sorties: ["bureau"],
    // Allumée par Will (14/12/2026) : `valideeParWill: true`, plus aucun drapeau de code. Pour l'apporteur seul : sortie bureau.
    pourQui: "Vous seul",
    quand: "Pour comprendre une commission ou une facture.",
    valideeParWill: true,
  },
];

/** Liste blanche : une clé inconnue ou non validée rend `null`. */
export function ficheServie(cle: string): SupportCatalogue | null {
  const f = CATALOGUE_FICHES.find((x) => x.cle === cle);
  return f && f.valideeParWill ? f : null;
}

/** Les fiches que l'apporteur peut ouvrir : celles que Will a validées, dans l'ordre du catalogue. */
export function fichesAffichables(): readonly SupportCatalogue[] {
  return CATALOGUE_FICHES.filter((f) => f.valideeParWill);
}

/** « À remettre à un client » ou « Pour moi » : une fiche « Pour moi » n'est jamais remise à un client. */
export function familleDe(f: SupportCatalogue): "remettre" | "pour-moi" {
  return f.categorie === "Pour moi" ? "pour-moi" : "remettre";
}

/**
 * Anciennes clés de fiche retirées du catalogue, avec la fiche qui les remplace (même dossier, même route).
 * `sites-web` (S09) est fusionnée dans `mise-en-place` (S07) depuis le 11/12/2026.
 */
export const CLES_REMPLACEES: Readonly<Record<string, string>> = { "sites-web": "mise-en-place" };

/** Le texte « A4 · 1 page » de la carte. */
export function formatLibelle(f: SupportCatalogue): string {
  return f.pages === 2 ? `${f.format} · recto-verso` : `${f.format} · 1 page`;
}

/** Recherche simple, sans accent ni casse, sur le titre et les mots-clés. Vide : tout. */
export function fichesCorrespondantes(
  fiches: readonly SupportCatalogue[],
  q: string,
): readonly SupportCatalogue[] {
  const norme = (x: string) =>
    x
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const mots = norme(q)
    .split(/[\s,]+/)
    .filter(Boolean);
  if (mots.length === 0) return fiches;
  return fiches.filter((f) => {
    const meule = norme([f.titre, ...f.motsCles, f.quand, f.pourQui].join(" "));
    return mots.some((m) => meule.includes(m));
  });
}
