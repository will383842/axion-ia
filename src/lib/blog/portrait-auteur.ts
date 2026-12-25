/**
 * Portrait de l'auteur des articles du blog 2027 (Williams Jullin).
 *
 * Fichiers propres au blog : ne remplace PAS `WILLIAMS_PHOTO` (`lib/seo/williams-person.ts`),
 * qui reste le portrait de l'accueil, de `/equipe/williams` et de `Organization.founder`.
 * Photo ajoutée au dépôt public avec l'accord de Will.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { SITE_URL } from "@/lib/seo";

const DOSSIER = "/illustrations/equipe-fondateur";

export const PORTRAIT_AUTEUR_BLOG = {
  src: `${DOSSIER}/williams-jullin-visage-104.webp`,
  /** Affiché en 52 px : 104 = écran 2x, 156 = 3x. */
  srcSet: `${DOSSIER}/williams-jullin-visage-104.webp 104w, ${DOSSIER}/williams-jullin-visage-156.webp 156w, ${DOSSIER}/williams-jullin-visage-240.webp 240w`,
  sizes: "52px",
  largeur: 104,
  hauteur: 104,
  alt: "Williams Jullin, fondateur d'Axion-IA.com",
  jsonLd: {
    url: `${SITE_URL}${DOSSIER}/williams-jullin-portrait-600.webp`,
    largeur: 600,
    hauteur: 600,
  },
} as const;

export const PORTRAIT_REPLI = "/illustrations/axion-ia-williams-jullin-fondateur-portrait.avif";

let fichierPresent: boolean | null = null;

/**
 * Le portrait du blog ; repli SEULEMENT si le fichier manque (résultat mis en cache).
 * `fichierExiste` force la réponse (tests).
 */
export function portraitAuteurBlog(fichierExiste?: boolean): {
  src: string;
  srcSet: string | null;
  sizes: string | null;
  largeur: number;
  hauteur: number;
  alt: string;
  /** `object-fit` à poser sur l'image : le repli n'est pas carré. */
  ajustement: "cover";
} {
  fichierPresent ??= existsSync(join(process.cwd(), "public", PORTRAIT_AUTEUR_BLOG.src));
  const p = PORTRAIT_AUTEUR_BLOG;
  if (fichierExiste ?? fichierPresent) {
    return {
      src: p.src,
      srcSet: p.srcSet,
      sizes: p.sizes,
      largeur: p.largeur,
      hauteur: p.hauteur,
      alt: p.alt,
      ajustement: "cover",
    };
  }
  return {
    src: PORTRAIT_REPLI,
    srcSet: null,
    sizes: null,
    largeur: p.largeur,
    hauteur: p.hauteur,
    alt: p.alt,
    ajustement: "cover",
  };
}

/** Pour les tests : vide le cache d'existence du fichier. */
export function reinitialiserCachePortrait(): void {
  fichierPresent = null;
}
