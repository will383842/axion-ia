/**
 * Données SEULES de la famille « Ce que l'IA fait pour vous » (aucun composant) : lues par le sitemap et le plan du site,
 * qui ne doivent pas charger le corps des pages. Une page n'y est listée que si sa clé d'interrupteur vaut « nouvelle ».
 */
export const CHEMIN_HUB = "/ce-que-l-ia-fait";
export const DATE_MAJ_ISO = "2026-12-19";

/** Les trois cas publiés, dans l'ordre de la page d'ensemble. */
export const CAS_USAGE: ReadonlyArray<{ slug: string; nom: string }> = [
  { slug: "trier-les-e-mails", nom: "Trier vos e-mails" },
  { slug: "veille-appels-d-offres", nom: "Veille des appels d’offres" },
  { slug: "tableaux-de-bord-sans-excel", nom: "Chiffres à jour, sans Excel" },
];

export const NOM_HUB = "Ce que l’IA fait pour vous";
