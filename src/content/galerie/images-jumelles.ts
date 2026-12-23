/**
 * Images JUMELLES de la galerie : même visuel (copie à une autre taille, ou même affiche recadrée)
 * publié sous deux fiches. SEUL fichier à modifier : « slug de la jumelle -> slug de la principale ».
 *
 * Effet : la fiche jumelle reste en ligne à la même adresse, en `index, follow` (jamais `noindex`,
 * qui contredirait la canonique), mais sa canonique pointe vers la principale, elle quitte le plan
 * du site d'images, et les « images voisines » ne montrent qu'une image par groupe.
 *
 * Règles (tenues par `src/server/image-bank/__tests__/images-jumelles.spec.tsx`) :
 *  - chaque paire a été vérifiée en OUVRANT les deux fichiers ;
 *  - principale = la version entière, puis la meilleure définition (une bannière 1920 × 1080
 *    agrandie et coupée sur les bords n'est pas la meilleure version) ;
 *  - une principale n'est jamais elle-même une jumelle (ni chaîne ni boucle) ;
 *  - ni la jumelle ni la principale n'est cachée (`images-masquees.ts`), retirée ou redirigée.
 *
 * Écartées volontairement (vrai contenu différent) : les deux schémas de facturation et les deux
 * « pipeline » (étapes, chiffres et textes différents). `…-intelligence-collective-equipe-innovation-carre`
 * est la copie d'une image CACHÉE : pas de canonique vers une page `noindex`, le propriétaire tranche.
 *
 * Retour arrière : retirer la ligne. Littéral pur, aucun import.
 */
const A = "axion-ia-";

export const IMAGES_JUMELLES: Readonly<Record<string, string>> = {
  // — Même image, à la taille près —
  [`${A}audit-ia-tableau-bord-kpi-avant-apres-transformation-carre`]: `${A}audit-ia-chaos-ordre-performance-gain-temps-couts-carre`,
  [`${A}audit-ia-synthese-executive-roi-priorites-implementation`]: `${A}audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie`,
  [`${A}audit-ia-schema-bilan-forces-faiblesses-opportunites-carre`]: `${A}audit-processus-automatiser-temps-couts-productivite-infographie`,
  [`${A}formation-ia-1-journee-gains-mesurables-carre`]: `${A}audit-ia-une-journee-mois-gagnes-switch-on-carre`,
  [`${A}equipe-experts-ia-accompagnement-360-transformation-digitale-carre`]: `${A}proposition-globe-4-services-formations-audit-implementations-carre`,
  [`${A}formation-ia-entreprises-vue-isometrique-participants-carre`]: `${A}formation-ia-1-jour-sur-mesure-generique-reserver-carre`,
  [`${A}formation-ia-resultats-mesurables-avant-apres-application-carre`]: `${A}formation-ia-avant-apres-une-journee-resultats-photo-carre`,
  [`${A}formation-ia-groupe-collaborateurs-salle-aprentissage-carre`]: `${A}intervention-ia-rapide-resultats-concrets-entreprise-carre`,
  [`${A}garantie-resultats-satisfaction-accompagnement-ia-carre`]: `${A}proposition-moins-taches-plus-valeur-carre`,
  [`${A}graphique-roi-implementation-ia-pme-courbe-croissance`]: `${A}graphique-processus-5-etapes-timeline-infographie`,
  [`${A}resultats-clients-temoignages-cas-concrets-pme-carre`]: `${A}proposition-temps-precieux-taches-processus-intelligents-carre`,
  [`${A}icone-app-fond-creme-500px`]: `${A}icone-app-fond-creme`,
  [`${A}logo-plat-couleur-fond-blanc-usage-standard-large`]: `${A}logo-horizontal-fond-blanc-bordure-orange`,
  [`${A}logo-blanc-fond-transparent-haute-resolution-site-web`]: `${A}logo-horizontal-fond-blanc`,
  [`${A}logo-horizontal-fond-blanc-500px`]: `${A}logo-horizontal-fond-blanc`,
  [`${A}logo-officiel-optimise-web-500kb-usage-general`]: `${A}logo-format-cercle-avatar-profil-linkedin-reseaux`,

  // — Même affiche : textes identiques, recadrée ou à peine redessinée —
  [`${A}formation-ia-1-jour-reserver-session-carre`]: `${A}formation-ia-1-jour-sur-mesure-generique-reserver-carre`,
  [`${A}audit-ia-analyse-processus-entreprise-consultant-banniere`]: `${A}audit-ia-entreprise-prete-intelligence-artificielle-banniere`,
  [`${A}audit-ia-cartographie-outils-existants-systeme-information-banniere`]: `${A}audit-ia-transformer-defis-opportunites-leviers-valeur-banniere`,
  [`${A}audit-ia-evaluation-maturite-digitale-entreprise-banniere`]: `${A}audit-ia-solutions-artisans-commercants-tpe-pme-eti-banniere`,
  [`${A}audit-ia-identification-gains-potentiels-automatisation-banniere`]: `${A}audit-ia-levier-croissance-mesurable-cartographie-roi-banniere`,
};

/** Slug de l'image principale si `slug` est une jumelle, sinon `null`. */
export function principaleDe(slug: string | null | undefined): string | null {
  return slug != null && Object.hasOwn(IMAGES_JUMELLES, slug)
    ? (IMAGES_JUMELLES[slug] ?? null)
    : null;
}

/** Garde une seule image par groupe de jumelles (la principale si elle est là), dans l'ordre reçu. */
export function sansJumelles<T>(
  images: ReadonlyArray<T>,
  slugDe: (image: T) => string,
  /** Fiche affichée : aucune de ses jumelles n'est gardée. */
  slugCourant?: string | null,
): T[] {
  const cle = (slug: string) => principaleDe(slug) ?? slug;
  const presents = new Set(images.map(slugDe));
  const vus = new Set<string>(slugCourant ? [cle(slugCourant)] : []);
  return images.filter((image) => {
    const slug = slugDe(image);
    const groupe = cle(slug);
    if (vus.has(groupe) || (groupe !== slug && presents.has(groupe))) return false;
    vus.add(groupe);
    return true;
  });
}
