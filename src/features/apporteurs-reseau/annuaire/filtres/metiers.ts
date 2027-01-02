/**
 * Sept familles de métiers, vers des codes NAF rév. 2 (20 au plus chacune, la borne du service).
 * Libellés recopiés de la liste Insee publiée par `@socialgouv/codes-naf` 1.1.1.
 * Aucun code dans deux familles.
 */
export const FAMILLES_METIERS = {
  // Bâtiment, métiers de bouche et soins à la personne les plus courants. L'artisanat compte bien plus de métiers.
  artisans: [
    "10.13B", // Charcuterie
    "10.71C", // Boulangerie et boulangerie-pâtisserie
    "10.71D", // Pâtisserie
    "16.23Z", // Fabrication de charpentes et d'autres menuiseries
    "41.20A", // Construction de maisons individuelles
    "43.12A", // Travaux de terrassement courants et travaux préparatoires
    "43.21A", // Travaux d'installation électrique dans tous locaux
    "43.22A", // Travaux d'installation d'eau et de gaz en tous locaux
    "43.22B", // Travaux d'installation d'équipements thermiques et de climatisation
    "43.29A", // Travaux d'isolation
    "43.31Z", // Travaux de plâtrerie
    "43.32A", // Travaux de menuiserie bois et PVC
    "43.32B", // Travaux de menuiserie métallique et serrurerie
    "43.33Z", // Travaux de revêtement des sols et des murs
    "43.34Z", // Travaux de peinture et vitrerie
    "43.91A", // Travaux de charpente
    "43.91B", // Travaux de couverture par éléments
    "43.99C", // Travaux de maçonnerie générale et gros œuvre de bâtiment
    "96.02A", // Coiffure
    "96.02B", // Soins de beauté
  ],
  // Commerces de détail en magasin les plus courants.
  commerces: [
    "47.11B", // Commerce d'alimentation générale
    "47.11C", // Supérettes
    "47.11D", // Supermarchés
    "47.21Z", // Commerce de détail de fruits et légumes en magasin spécialisé
    "47.22Z", // Commerce de détail de viandes et de produits à base de viande en magasin spécialisé
    "47.24Z", // Commerce de détail de pain, pâtisserie et confiserie en magasin spécialisé
    "47.25Z", // Commerce de détail de boissons en magasin spécialisé
    "47.29Z", // Autres commerces de détail alimentaires en magasin spécialisé
    "47.52A", // Commerce de détail de quincaillerie, peintures et verres en petites surfaces (moins de 400 m2)
    "47.54Z", // Commerce de détail d'appareils électroménagers en magasin spécialisé
    "47.59A", // Commerce de détail de meubles
    "47.62Z", // Commerce de détail de journaux et papeterie en magasin spécialisé
    "47.64Z", // Commerce de détail d'articles de sport en magasin spécialisé
    "47.71Z", // Commerce de détail d'habillement en magasin spécialisé
    "47.72A", // Commerce de détail de la chaussure
    "47.73Z", // Commerce de détail de produits pharmaceutiques en magasin spécialisé
    "47.75Z", // Commerce de détail de parfumerie et de produits de beauté en magasin spécialisé
    "47.76Z", // Commerce de détail de fleurs, plantes, graines, engrais, animaux de compagnie et aliments pour ces animaux en magasin spécialisé
    "47.77Z", // Commerce de détail d'articles d'horlogerie et de bijouterie en magasin spécialisé
    "47.78A", // Commerces de détail d'optique
  ],
  // Restaurants, restauration rapide, traiteurs, cafés et bars. Sans la restauration collective.
  restaurants: [
    "56.10A", // Restauration traditionnelle
    "56.10B", // Cafétérias et autres libres-services
    "56.10C", // Restauration de type rapide
    "56.21Z", // Services des traiteurs
    "56.30Z", // Débits de boissons
  ],
  // Vente, entretien et réparation d'automobiles et de motos. Sans le contrôle technique.
  garages: [
    "45.11Z", // Commerce de voitures et de véhicules automobiles légers
    "45.19Z", // Commerce d'autres véhicules automobiles
    "45.20A", // Entretien et réparation de véhicules automobiles légers
    "45.20B", // Entretien et réparation d'autres véhicules automobiles
    "45.32Z", // Commerce de détail d'équipements automobiles
    "45.40Z", // Commerce et réparation de motocycles
  ],
  // Professions de bureau et de santé qui parlent de leur « cabinet ».
  cabinets: [
    "66.22Z", // Activités des agents et courtiers d'assurances
    "69.10Z", // Activités juridiques
    "69.20Z", // Activités comptables
    "70.22Z", // Conseil pour les affaires et autres conseils de gestion
    "71.11Z", // Activités d'architecture
    "71.12A", // Activité des géomètres
    "71.12B", // Ingénierie, études techniques
    "74.90A", // Activité des économistes de la construction
    "75.00Z", // Activités vétérinaires
    "86.21Z", // Activité des médecins généralistes
    "86.22C", // Autres activités des médecins spécialistes
    "86.23Z", // Pratique dentaire
    "86.90D", // Activités des infirmiers et des sages-femmes
    "86.90E", // Activités des professionnels de la rééducation, de l’appareillage et des pédicures-podologues
  ],
  // Petits ateliers les plus courants SEULEMENT : l'industrie compte plus de 200 codes et ne tient pas en 20.
  industrie: [
    "10.13A", // Préparation industrielle de produits à base de viande
    "10.51C", // Fabrication de fromage
    "16.10A", // Sciage et rabotage du bois, hors imprégnation
    "18.12Z", // Autre imprimerie (labeur)
    "22.29A", // Fabrication de pièces techniques à base de matières plastiques
    "23.61Z", // Fabrication d'éléments en béton pour la construction
    "25.11Z", // Fabrication de structures métalliques et de parties de structures
    "25.12Z", // Fabrication de portes et fenêtres en métal
    "25.50B", // Découpage, emboutissage
    "25.61Z", // Traitement et revêtement des métaux
    "25.62A", // Décolletage
    "25.62B", // Mécanique industrielle
    "25.73B", // Fabrication d'autres outillages
    "28.29B", // Fabrication d'autres machines d'usage général
    "28.99B", // Fabrication d'autres machines spécialisées
    "31.01Z", // Fabrication de meubles de bureau et de magasin
    "31.09B", // Fabrication d’autres meubles et industries connexes de l’ameublement
    "32.50A", // Fabrication de matériel médico-chirurgical et dentaire
    "33.12Z", // Réparation de machines et équipements mécaniques
    "33.20B", // Installation de machines et équipements mécaniques
  ],
  // APPROCHÉ : « association » est une forme juridique, pas une activité. Ces codes sont ceux où les
  // associations sont nombreuses ; ils rendent aussi des sociétés et en manquent d'autres.
  associations: [
    "85.51Z", // Enseignement de disciplines sportives et d'activités de loisirs
    "85.52Z", // Enseignement culturel
    "88.10A", // Aide à domicile
    "88.10B", // Accueil ou accompagnement sans hébergement d’adultes handicapés ou de  personnes âgées
    "88.91A", // Accueil de jeunes enfants
    "88.91B", // Accueil ou accompagnement sans hébergement d’enfants handicapés
    "88.99A", // Autre accueil ou accompagnement sans hébergement d’enfants et d’adolescents
    "88.99B", // Action sociale sans hébergement n.c.a.
    "90.01Z", // Arts du spectacle vivant
    "93.12Z", // Activités de clubs de sports
    "94.11Z", // Activités des organisations patronales et consulaires
    "94.12Z", // Activités des organisations professionnelles
    "94.99Z", // Autres organisations fonctionnant par adhésion volontaire
  ],
} as const satisfies Record<string, readonly string[]>;

export type FamilleMetier = keyof typeof FAMILLES_METIERS;

/** `null` : famille hors de la liste. */
export function nafDuMetier(metier: unknown): string[] | null {
  if (typeof metier !== "string" || !Object.hasOwn(FAMILLES_METIERS, metier)) return null;
  return [...FAMILLES_METIERS[metier as FamilleMetier]];
}
