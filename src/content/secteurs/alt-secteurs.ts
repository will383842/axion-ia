/**
 * Texte alternatif (français) des 10 photos `/illustrations/secteurs/<slug>.avif` :
 * ce qu'on voit sur l'image, ≤ 125 caractères (V8, retenu par le jury F).
 * Source unique : manifeste d'images (`lib/seo/page-images.ts`), tuiles de l'accueil,
 * exemples de /journee-ia et fiches formation. Texte seulement, côté serveur.
 */
export const ALT_SECTEUR_FR: Readonly<Record<string, string>> = {
  btp_immobilier:
    "Vue aérienne d'un grand chantier : six ouvriers en casques et gilets fluo, debout sur une dalle de béton",
  commerce_retail:
    "Deux femmes à un comptoir de boutique : l'une tient une tablette d'encaissement, des produits en rayon derrière elles",
  sante_medecine: "Équipe médicale en tenue de bloc autour d'une table d'instruments",
  industrie_logistique:
    "Une femme marche seule dans une immense allée d'entrepôt bordée de hauts rayonnages de cartons",
  comptabilite_finance:
    "Poste de travail d'un comptable : ordinateur portable, lunettes et carnet vierge sur un bureau blanc",
  artisanat_services:
    "Vue de dessus d'un établi : mains tenant une petite pièce de métal, assiette de boutons bleus, crayon et outils",
  juridique:
    "Rayonnage de bibliothèque en bois sombre avec de vieux livres reliés, sous un éclairage chaud",
  restauration_hotellerie:
    "Un cuisinier en veste blanche découpe des aliments dans une cuisine professionnelle en inox",
  rh_recrutement:
    "Trois femmes en entretien autour d'une table blanche, un ordinateur portable devant elles, dans une salle de réunion",
  collectivites_public:
    "Vaste salle de lecture d'une bibliothèque publique : hautes fenêtres cintrées, longues tables et lecteurs",
};

export const altSecteur = (slug: string): string => {
  const alt = ALT_SECTEUR_FR[slug];
  if (!alt) throw new Error(`Aucun alt pour le secteur « ${slug} »`);
  return alt;
};
