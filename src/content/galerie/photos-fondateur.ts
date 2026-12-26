/**
 * Photos de la galerie où apparaît le fondateur, Williams Jullin : liste EXPLICITE, tenue à la main.
 * Décision du propriétaire (22/12/2026) : elles sont toutes « tous droits réservés », sans autorisation
 * de presse ni de citation, comme le disent les mentions légales, même si leur ligne en base dit encore
 * CC BY 4.0 (`licenceAffichee`, règle d'affichage, sans écriture en base). Les autres images restent en CC BY 4.0.
 *
 * Aucune reconnaissance de visage : une photo entre ici à la main. Le test
 * `src/server/image-bank/__tests__/photos-fondateur-droits-reserves.spec.ts` rougit si une fiche, un texte ou un fichier du
 * dépôt au nom du fondateur manque à la liste.
 * Module PUR, sans aucun import.
 */
export const SLUGS_PHOTOS_FONDATEUR: readonly string[] = [
  // Lot `docs/image-bank/williams/fiches.json`
  "axion-ia-williams-jullin-discussion-atelier-bureau",
  "axion-ia-williams-jullin-echange-atelier-ceramique",
  "axion-ia-williams-jullin-journee-ia-sante",
  "axion-ia-williams-jullin-plans-atelier-menuiserie",
  "axion-ia-williams-jullin-presentation-ia-controle-qualite-industrie",
  "axion-ia-williams-jullin-reunion-dirigeant",
  "axion-ia-williams-jullin-visite-atelier-industriel-tablette",
  // Portraits de la banque (`prisma/seeds/image-bank/manifeste-photos-fondateur.json`)
  "williams-jullin-entretien-en-etablissement-de-sante",
  "williams-jullin-portrait-a-son-bureau",
  "williams-jullin-portrait-au-bord-de-la-mer",
  "williams-jullin-portrait-en-chemise-noire",
  "williams-jullin-portrait-pres-d-un-muret-de-pierre",
  "williams-jullin-portrait-sur-une-terrasse",
  // Portrait officiel de l'espace presse
  "axion-ia-fondateur-williams-jullin-portrait-professionnel",
  // Retirées du site (`images-retirees.ts`), leur ligne peut rester en base
  "axion-ia-williams-jullin-portrait-salle-de-reunion",
  "williams-jullin-reunion-de-travail-en-salle-de-reunion",
];

const SLUGS: ReadonlySet<string> = new Set(SLUGS_PHOTOS_FONDATEUR);

/** Vrai si l'un des deux slugs (traduction ou image) est dans la liste. */
export function estPhotoDuFondateur(image: {
  slug?: string | null;
  slugCanonique?: string | null;
}): boolean {
  return SLUGS.has(image.slug ?? "") || SLUGS.has(image.slugCanonique ?? "");
}

/**
 * Règle de NOM d'un dépôt d'image, la même que le semis (`toujoursReservee` de
 * `scripts/seed-images.cjs`, copié seul dans le conteneur : il ne peut pas la lire ici).
 * Test croisé : `src/server/image-bank/__tests__/depot-console-photo-fondateur.spec.ts`.
 */
export function estNomDePhotoDuFondateur(slug: string): boolean {
  return /(^|-)williams-jullin(-|$)/.test(slug);
}

/**
 * Règle unique au DÉPÔT d'une image (console, semis, conversion) : la liste connue OU le nom.
 * Vrai : tous droits réservés, jamais CC BY.
 */
export function photoDuFondateurAuDepot(slug: string): boolean {
  return estPhotoDuFondateur({ slug }) || estNomDePhotoDuFondateur(slug);
}

/**
 * Vrai si le FICHIER est un portrait du fondateur servi hors de la galerie (`/illustrations/…`), d'après
 * son nom : les pages et le plan d'images des services ne le déclarent alors jamais en CC BY.
 */
export function estFichierPhotoDuFondateur(src: string): boolean {
  return /william|jullin|fondateur|founder/i.test(src.split("/").pop() ?? "");
}
