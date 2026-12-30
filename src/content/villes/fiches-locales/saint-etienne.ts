// Fiche locale Saint-Étienne : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-02.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_SAINT_ETIENNE: FicheLocale = {
  slug: "saint-etienne",
  nomVille: "Saint-Étienne",
  dateFiche: "2026-12-02",
  population: {
    valeur: 173136,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/42218?fields=nom,population,epci",
    consulteLe: "2026-12-02",
  },
  epci: {
    nom: "Saint-Étienne Métropole",
    code: "244200770",
    population: 408391,
    nombreCommunes: 53,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/244200770/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/244200770?fields=nom,population",
    communes: [
      "Aboën",
      "Andrézieux-Bouthéon",
      "Caloire",
      "Cellieu",
      "Chagnon",
      "Chambœuf",
      "Châteauneuf",
      "Dargoire",
      "Doizieux",
      "Farnay",
      "Firminy",
      "Fontanès",
      "Fraisses",
      "Genilac",
      "L'Étrat",
      "L'Horme",
      "La Fouillouse",
      "La Gimond",
      "La Grand-Croix",
      "La Ricamarie",
      "La Talaudière",
      "La Terrasse-sur-Dorlay",
      "La Tour-en-Jarez",
      "La Valla-en-Gier",
      "Le Chambon-Feugerolles",
      "Lorette",
      "Marcenod",
      "Pavezin",
      "Rive-de-Gier",
      "Roche-la-Molière",
      "Rozier-Côtes-d'Aurec",
      "Saint-Bonnet-les-Oules",
      "Saint-Chamond",
      "Saint-Christo-en-Jarez",
      "Saint-Étienne",
      "Saint-Galmier",
      "Saint-Genest-Lerpt",
      "Saint-Héand",
      "Saint-Jean-Bonnefonds",
      "Saint-Joseph",
      "Saint-Martin-la-Plaine",
      "Saint-Maurice-en-Gourgois",
      "Saint-Nizier-de-Fornas",
      "Saint-Paul-en-Cornillon",
      "Saint-Paul-en-Jarez",
      "Saint-Priest-en-Jarez",
      "Saint-Romain-en-Jarez",
      "Sainte-Croix-en-Jarez",
      "Sorbiers",
      "Tartaras",
      "Unieux",
      "Valfleury",
      "Villars",
    ],
    consulteLe: "2026-12-02",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 5284,
    salaries: 55530,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20(%2242218%22)",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20(%2242218%22)&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-02",
    secteurs: [
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 1123,
        salaries: 11350,
      },
      {
        code: "GZ",
        libelle: "Commerce",
        etablissements: 1073,
        salaries: 8829,
      },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 565,
        salaries: 11909,
      },
      {
        code: "RU",
        libelle: "Autres activités de services",
        etablissements: 564,
        salaries: 2379,
      },
    ],
    infoCom: {
      etablissements: 160,
      salaries: 1687,
    },
    extras: {
      transports: {
        etablissements: 8,
        salaries: 438,
      },
      agroalimentaire: {
        etablissements: 109,
        salaries: 931,
      },
    },
  },
  institutions: [
    {
      nom: "Université Jean Monnet",
      categorie: "universite",
      url: "https://www.univ-st-etienne.fr/",
      role: "université stéphanoise",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Cité du design",
      categorie: "ecole",
      url: "https://www.citedudesign.com/",
      role: "lieu de création et de formation au design, adossé à l’école d’art et de design",
      consulteLe: "2026-12-02",
    },
    {
      nom: "Mines Saint-Étienne",
      categorie: "ecole",
      url: "https://www.mines-stetienne.fr/",
      role: "grande école d’ingénieurs tournée vers l’industrie et la santé",
      consulteLe: "2026-12-02",
    },
    {
      nom: "CIMES",
      categorie: "pole",
      url: "https://www.cimes-hub.com/",
      role: "pôle de compétitivité de la mécanique en Auvergne-Rhône-Alpes",
      consulteLe: "2026-12-02",
    },
  ],
  prose: {
    tissu:
      "Saint-Étienne recense 5 284 établissements employeurs privés et 55 530 salariés (Urssaf, 31 décembre 2025). Le trio de tête est classique : activités scientifiques et techniques (1 123), commerce (1 073), puis part privée de l’administration, de l’enseignement, de la santé et de l’action sociale (565). Ce dernier bloc emploie 11 909 salariés, davantage que le commerce. Les autres services complètent le quatuor (564), et l’industrie reste visible avec 109 établissements agroalimentaires.",
    ecosysteme:
      "La formation et la création se repèrent à trois adresses : l’Université Jean Monnet, Mines Saint-Étienne (école d’ingénieurs tournée vers l’industrie et la santé) et la Cité du design, lieu de création et de formation au design. Le pôle de compétitivité CIMES rassemble pour sa part la mécanique en Auvergne-Rhône-Alpes. Du dessin d’objets à la mécanique, ces repères parlent de fabrication et de conception ; chez un artisan ou un bureau d’études, cela se traduit souvent par des devis à préparer avec soin.",
    zone: "Saint-Étienne Métropole compte 53 communes et 408 391 habitants, d’Aboën à Andrézieux-Bouthéon, avec Caloire, Cellieu et Chagnon. Les équipes reçoivent la journée dans leurs propres murs, en ville comme sur un site excentré, car nous n’entretenons aucun bureau dans la Loire. Une entreprise installée hors du centre-ville réserve donc la même journée qu’un cabinet du centre.",
  },
  faqLocale: [
    {
      q: "Les entreprises stéphanoises sont-elles surtout industrielles ?",
      a: "Le tableau de l’Urssaf est plus nuancé : sur 5 284 établissements, 1 123 relèvent des activités scientifiques et techniques et 1 073 du commerce. L’industrie reste présente (109 établissements agroalimentaires, 8 dans les matériels de transport), mais elle n’est plus seule. La journée s’adapte à l’activité réelle de votre site.",
    },
    {
      q: "Venez-vous dans les communes autour de Saint-Étienne ?",
      a: "Oui, dans les 53 communes de la métropole, d’Aboën à Andrézieux-Bouthéon ou à Chagnon. Il n’y a pas de bureau ligérien à rejoindre : nous venons dans vos locaux. La date et l’adresse se calent lors d’un premier échange gratuit. Le programme est le même que dans toute autre ville française.",
    },
    {
      q: "Quels repères d’innovation existent à Saint-Étienne ?",
      a: "Plusieurs repères : la Cité du design, Mines Saint-Étienne, l’Université Jean Monnet et le pôle CIMES, consacré à la mécanique en Auvergne-Rhône-Alpes. Design, ingénierie, université et mécanique dessinent des profils variés ; pour savoir ce que propose chacun, adressez-vous directement à lui.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Le musée d’Art et d’Industrie raconte ce que Saint-Étienne a longtemps fabriqué : des armes, des rubans et des cycles. La Cité du design s’est installée sur le site de l’ancienne Manufacture d’armes, et la ville y organise la Biennale internationale design, lancée en 1998. Depuis 2010, elle appartient au réseau des Villes créatives de l’UNESCO pour le design, et c’est la seule en France à y figurer.",
        sources: [
          "https://pop.culture.gouv.fr/notice/museo/M1023",
          "https://www.france.fr/en/event/saint-etienne-international-design-biennial/",
          "https://loiretourisme.com/en/your-wishes/architecture-of-yesterday-and-today/city-of-design",
        ],
      },
      {
        texte:
          "À Firminy, commune de la métropole, la Maison de la Culture figure au patrimoine mondial de l’UNESCO depuis juillet 2016 avec d’autres œuvres de Le Corbusier, et l’église Saint-Pierre, inaugurée en novembre 2006, complète le site. En ville, la place du Peuple servait déjà de lieu de marché et de rassemblement au XVIIᵉ siècle ; le marché de la place Jacquard figure parmi ceux que l’office de tourisme recense.",
        sources: [
          "https://www.france.fr/fr/article/visitez-site-corbusier-firminy/",
          "https://www.loiretourisme.com/en/the-loire/saint-etienne-metropole/things-to-see-to-do/ensemble-le-corbusier/",
          "https://www.loiretourisme.com/en/get-out-and-move/profiter/la-place-du-peuple-saint-etienne-en-3632751/",
          "https://www.saint-etienne-hors-cadre.fr/en/?p=100971",
          "https://www.loiretourisme.com/en/get-out-and-move/agenda/all-the-agenda/marche-de-jacquard-saint-etienne-en-3355307/",
        ],
      },
      {
        texte:
          "Autour de la ville, Andrézieux-Bouthéon et La Fouillouse se partagent un site de 120 hectares consacré aux activités industrielles, où le parc d’activités ZAIN s’adresse aux PME et aux entreprises de taille intermédiaire de l’industrie. À Rive-de-Gier, la cheminée de l’aciérie compte parmi les cheminées d’usine que Saint-Étienne Métropole met en lumière, en mémoire du passé industriel du territoire.",
        sources: [
          "https://eco.saint-etienne-metropole.fr/en/dedicated-business-parks/",
          "https://www.banquedesterritoires.fr/saint-etienne-metropole-pleins-feux-sur-les-cheminees-dusine-42",
        ],
      },
    ],
  },
};
