/**
 * Images montrées sur les pages d'offre (« … en images ») : celles qui sont dans le sujet, dans
 * l'ordre voulu, et celles qu'une page ne montre jamais. Lue par `fichesGaleriePourService`.
 * Une image écartée reste publiée partout ailleurs (galerie, plan du site, sa fiche).
 */

export interface ImagesDeService {
  /** Slugs FR montrés en premier, dans cet ordre. */
  readonly preferees: ReadonlyArray<string>;
  /** Slugs FR jamais montrés pour ce service, même en complément. */
  readonly ecartees: ReadonlyArray<string>;
}

const A = "axion-ia-";

/** Clé : les modules demandés, triés puis joints par « + » (voir `imagesDeService`). */
export const IMAGES_PAR_SERVICE: Readonly<Record<string, ImagesDeService>> = {
  implementations: {
    preferees: [
      `${A}tri-traitement-emails-ia`,
      `${A}automatisation-devis-entreprise`,
      `${A}crm-ia-suivi-clients-banniere`,
      `${A}compte-rendu-reunion-ecrit-automatiquement-equipe-bureau-banniere`,
    ],
    ecartees: [`${A}referencement-seo-geo-visible-google-ia`],
  },
  // La Journée IA.
  "audits+interventions": {
    preferees: [
      `${A}williams-jullin-journee-ia-sante`,
      `${A}photo-formation-ia-equipe-mixte-exercices-pratiques-resultat`,
      `${A}formation-intelligence-artificielle-equipes`,
      `${A}audit-ia-gains-productivite-rentabilite`,
    ],
    ecartees: [],
  },
};

/** Listes du service désigné par ces modules, quel que soit leur ordre. */
export function imagesDeService(modules: ReadonlyArray<string>): ImagesDeService | undefined {
  return IMAGES_PAR_SERVICE[[...modules].sort().join("+")];
}
