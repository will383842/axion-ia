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
  /** « Quand l'utiliser », une phrase, pour la carte du hub « Mes supports ». Absent : la carte n'a pas cette ligne. */
  quand?: string;
  /** « Pour qui », pour la carte du hub. Absent : on retombe sur `publics`. */
  pourQui?: string;
  /** Texte validé par Will : tant que c'est `false`, la route répond 404. */
  valideeParWill: boolean;
}

export const CATALOGUE_FICHES: readonly SupportCatalogue[] = [
  {
    cle: "journee-ia",
    id: "S03",
    categorie: "Parler d'un sujet",
    titre: "La Journée IA",
    motsCles: ["journée", "audit", "formation", "garantie", "prix"],
    publics: ["TPE", "PME"],
    format: "A4",
    quand: "L'entreprise veut commencer concrètement, en une journée.",
    pourQui: "Dirigeants de TPE et PME",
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
    quand: "Premier contact, quand le besoin est encore flou.",
    pourQui: "Toute entreprise",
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

/** « À remettre à un client » ou « Pour moi » : la famille d'une fiche du catalogue. */
export function familleDe(f: SupportCatalogue): "remettre" | "pour-moi" {
  return f.categorie === "Pour moi" ? "pour-moi" : "remettre";
}

/** Le texte « A4 · 1 page » de la carte. */
export function formatLibelle(f: SupportCatalogue): string {
  return `${f.format} · 1 page`;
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
