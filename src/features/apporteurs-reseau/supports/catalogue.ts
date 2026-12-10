/**
 * Le catalogue des supports de l'espace apporteur : PUR (aucune base, aucun rendu). La route PDF n'exécute que
 * les fiches de cette liste blanche, allumées une à une par `valideeParWill`.
 */
export type CategorieSupport =
  | "Me présenter"
  | "Parler d'un sujet"
  | "Après un échange"
  | "Événements et challenges"
  | "Pour moi";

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
  /** « Quand l'utiliser », une phrase, pour la carte du hub « Mes supports ». Absent : la carte n'a pas cette ligne. */
  quand?: string;
  /** « Pour qui », pour la carte du hub. Absent : on retombe sur `publics`. */
  pourQui?: string;
  /** Texte validé par Will : tant que c'est `false`, la route répond 404. */
  valideeParWill: boolean;
}

/** La clé de l'affiche Journée IA (S03) : la seule fiche derrière l'interrupteur `equipe.apporteur_affiche_journee_ia`. */
export const CLE_AFFICHE_JOURNEE_IA = "journee-ia";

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
    // `equipe.apporteur_affiche_journee_ia` est allumé (route et hub) : éteinte tant que ses quatre conditions
    // ne sont pas réunies.
    format: "A4",
    pages: 2,
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    quand: "L'entreprise veut commencer concrètement, en une journée.",
    pourQui: "Entreprises, associations, collectivités",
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
    quand: "Premier contact, quand le besoin est encore flou.",
    pourQui: "Toute entreprise",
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
    valideeParWill: false,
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
    valideeParWill: false,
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
    valideeParWill: false,
  },
  {
    cle: "sites-web",
    id: "S09",
    categorie: "Parler d'un sujet",
    titre: "Sites web augmentés par l'IA",
    motsCles: ["site web", "chatbot", "boutique en ligne", "Shopify", "WooCommerce", "assistant"],
    publics: ["TPE", "PME"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    valideeParWill: false,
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
    valideeParWill: false,
  },
  {
    cle: "mise-en-place",
    id: "S07",
    categorie: "Parler d'un sujet",
    titre: "Mettre l'IA au travail",
    motsCles: ["mise en place", "assistant", "pilote", "logiciels", "documents", "maintenance"],
    publics: ["PME", "ETI", "grand programme"],
    format: "A4",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    valideeParWill: false,
  },
  {
    cle: "prochaine-etape",
    id: "S10",
    categorie: "Après un échange",
    titre: "Prochaine étape (A5)",
    motsCles: ["merci", "diagnostic", "rendez-vous", "après un échange", "pack de départ"],
    publics: ["TPE", "PME", "ETI"],
    format: "A5",
    audience: "client",
    sorties: ["bureau", "imprimeur"],
    valideeParWill: false,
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
    // Éteinte tant que Will n'a pas décidé de l'allumer (pas d'avocat : information générale, VERIFICATION-LOI-IA.md).
    valideeParWill: false,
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
    // Éteinte tant que Will n'a pas validé le texte.
    valideeParWill: false,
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

/** « À remettre à un client » ou « Pour moi » : la famille d'une fiche du catalogue. */
export function familleDe(f: SupportCatalogue): "remettre" | "pour-moi" {
  return f.categorie === "Pour moi" ? "pour-moi" : "remettre";
}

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
    const meule = norme([f.titre, ...f.motsCles, f.quand ?? "", f.pourQui ?? ""].join(" "));
    return mots.some((m) => meule.includes(m));
  });
}
