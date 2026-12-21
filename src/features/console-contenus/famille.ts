// Famille (couleur) d'un contenu. Fonction PURE : une seule définition pour toute la console.
//   Actualité : `isNews` ou type `blog_from_rss`
//   Ville     : ancrage ville renseigné, ou l'un des types locaux
//   Guide     : tout le reste

export type Famille = "guide" | "ville" | "actualite";

export const LIBELLE_FAMILLE: Readonly<Record<Famille, string>> = {
  guide: "Guide",
  ville: "Ville",
  actualite: "Actualité",
};

/** Classe CSS de couleur de chaque famille (voir `contenus.css`). */
export const CLASSE_FAMILLE: Readonly<Record<Famille, string>> = {
  guide: "cc-g",
  ville: "cc-v",
  actualite: "cc-ac",
};

const TYPES_VILLE: ReadonlySet<string> = new Set([
  "landing_ville",
  "faq_geo",
  "case_study_local",
  "top_x_in_y",
  "how_to_x_in_y",
  "best_for_x_in_y",
]);

export interface EntreeFamille {
  readonly isNews?: boolean | null;
  readonly contentType?: string | null;
  readonly anchorVilleSlug?: string | null;
}

export function familleDe(e: EntreeFamille): Famille {
  if (e.isNews === true || e.contentType === "blog_from_rss") return "actualite";
  if (
    (typeof e.anchorVilleSlug === "string" && e.anchorVilleSlug !== "") ||
    (typeof e.contentType === "string" && TYPES_VILLE.has(e.contentType))
  ) {
    return "ville";
  }
  return "guide";
}

/** Pastille (`cc-tag`) de chaque famille : Guide prune, Ville vert, Actualité framboise (maquettes v2 ; une seule source : accueil, campagnes et relecture la lisent ici). */
export const TAG_FAMILLE: Readonly<Record<Famille, string>> = {
  guide: "cc-prune",
  ville: "cc-vert",
  actualite: "cc-framb",
};

/** Famille d'une CAMPAGNE, lue sur son nom (« Villes : … », « Actus de la semaine », sinon Guide). */
export function familleDeCampagne(nom: string): Famille {
  if (/^\s*actu/i.test(nom)) return "actualite";
  if (/^\s*vill/i.test(nom)) return "ville";
  return "guide";
}

/**
 * Libellé COURT d'un contenu pour une pastille : le mot avant « : » (ville ou mot-clé) s'il est
 * court, « Actu » pour une actualité, sinon les premiers mots. Le titre complet reste au survol.
 */
export function libelleCourt(titre: string, famille: Famille, max = 22): string {
  if (famille === "actualite") return "Actu";
  const net = titre.trim();
  const [avant = net, ...suite] = net.split(/\s:\s/);
  const reste = suite.join(" : ").trim();
  // Préfixe générique (« Guide : … ») : le sujet qui suit dit mieux de quoi il s'agit.
  const net2 = /^guides?$/i.test(avant) && reste ? reste : net;
  if (net2 !== net) return libelleCourt(net2, famille, max);
  if (avant !== net && avant.length > 0 && avant.length <= max) return avant;
  if (net.length <= max) return net;
  const mots = net.split(/\s+/);
  let sortie = "";
  for (const m of mots) {
    const essai = sortie ? `${sortie} ${m}` : m;
    if (essai.length > max) break;
    sortie = essai;
  }
  return `${sortie || net.slice(0, max)}…`;
}
