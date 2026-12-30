/**
 * Dessin d'un article sans photo : choisi d'après son adresse parmi ceux qui racontent le sujet de
 * sa rubrique, puis décalé s'il répète son voisin (de gauche ou du dessus). Fonctions pures.
 */
import type { Scene } from "./nv";

const PAR_RUBRIQUE: Readonly<Record<string, ReadonlyArray<Scene>>> = {
  "blog-audits-ia": ["audit", "conformite", "appel_offres"],
  "blog-formations-ia": ["formation", "coaching", "tpe"],
  "blog-implementations-ia": ["implementation", "web", "tpe"],
  "blog-coaching-1-to-1": ["coaching", "tpe", "formation"],
  "blog-sites-web-augmentes": ["web", "tpe", "implementation"],
};
const SANS_RUBRIQUE: ReadonlyArray<Scene> = ["implementation", "tpe", "audit"];

function empreinte(texte: string): number {
  let h = 0;
  for (let i = 0; i < texte.length; i++) h = (h * 31 + texte.charCodeAt(i)) >>> 0;
  return h;
}

/** Les dessins admis pour l'article, le préféré en tête. */
function admis(slug: string, categorySlug: string | null, choisi?: Scene): Scene[] {
  const base = PAR_RUBRIQUE[categorySlug ?? ""] ?? SANS_RUBRIQUE;
  const d = empreinte(slug) % base.length;
  const tournes = [...base.slice(d), ...base.slice(0, d)];
  return choisi ? [choisi, ...tournes.filter((s) => s !== choisi)] : tournes;
}

export function dessinDe(slug: string, categorySlug: string | null, choisi?: Scene): Scene {
  return admis(slug, categorySlug, choisi)[0]!;
}

/** Un dessin par article, dans l'ordre de la liste ; `null` pour un article qui a sa photo. */
export function dessinsSansVoisins(
  articles: ReadonlyArray<{ slug: string; categorySlug: string | null; photo?: unknown }>,
  choix: Readonly<Record<string, Scene>> = {},
): Array<Scene | null> {
  const poses: Array<Scene | null> = [];
  articles.forEach((a, i) => {
    if (a.photo) {
      poses.push(null);
      return;
    }
    const candidats = admis(a.slug, a.categorySlug, choix[a.slug]);
    // Grille de trois colonnes : voisin de gauche (i - 1) et du dessus (i - 3).
    const gauche = poses[i - 1];
    const dessus = poses[i - 3];
    poses.push(candidats.find((s) => s !== gauche && s !== dessus) ?? candidats[0]!);
  });
  return poses;
}
