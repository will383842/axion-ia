// Fiche locale Avignon : chiffres Urssaf (open.urssaf.fr) et geo.api.gouv.fr relevés le 2026-12-03.
// Aucun chiffre sans source (voir les champs url*) ; la prose ne reprend que ces champs.
import type { FicheLocale } from "./types";

export const FICHE_AVIGNON: FicheLocale = {
  slug: "avignon",
  nomVille: "Avignon",
  dateFiche: "2026-12-03",
  population: {
    valeur: 92188,
    source: "INSEE, population municipale, via geo.api.gouv.fr",
    url: "https://geo.api.gouv.fr/communes/84007?fields=nom,population,epci",
    consulteLe: "2026-12-03",
  },
  epci: {
    nom: "CA du Grand Avignon (COGA)",
    code: "248400251",
    population: 199932,
    nombreCommunes: 16,
    source: "geo.api.gouv.fr (intercommunalités)",
    url: "https://geo.api.gouv.fr/epcis/248400251/communes?fields=nom,code,population",
    urlPopulation: "https://geo.api.gouv.fr/epcis/248400251?fields=nom,population",
    communes: [
      "Avignon",
      "Caumont-sur-Durance",
      "Entraigues-sur-la-Sorgue",
      "Jonquerettes",
      "Le Pontet",
      "Les Angles",
      "Morières-lès-Avignon",
      "Pujaut",
      "Rochefort-du-Gard",
      "Roquemaure",
      "Saint-Saturnin-lès-Avignon",
      "Sauveterre",
      "Saze",
      "Vedène",
      "Velleron",
      "Villeneuve-lès-Avignon",
    ],
    consulteLe: "2026-12-03",
  },
  entreprises: {
    millesime: 2025,
    perimetre: "commune",
    etablissements: 4038,
    salaries: 38435,
    urlTotal:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&where=code_commune%20in%20%28%2284007%22%29",
    urlSecteurs:
      "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets/etablissements-et-effectifs-salaries-au-niveau-commune-x-ape-last/records?select=secteur_na17%2C%20sum(nombre_d_etablissements_2025)%20as%20e%2C%20sum(effectifs_salaries_2025)%20as%20s&group_by=secteur_na17&order_by=e%20desc&where=code_commune%20in%20%28%2284007%22%29&limit=20",
    source:
      "Urssaf, établissements employeurs et effectifs salariés du secteur privé, par commune et APE (au 31/12/2025)",
    consulteLe: "2026-12-03",
    secteurs: [
      { code: "GZ", libelle: "Commerce", etablissements: 945, salaries: 6742 },
      {
        code: "MN",
        libelle: "Activités scientifiques, techniques et services administratifs",
        etablissements: 745,
        salaries: 6705,
      },
      { code: "IZ", libelle: "Hébergement et restauration", etablissements: 456, salaries: 2802 },
      { code: "RU", libelle: "Autres activités de services", etablissements: 446, salaries: 2005 },
      {
        code: "OQ",
        libelle: "Administration, enseignement, santé et action sociale (part privée)",
        etablissements: 407,
        salaries: 7645,
      },
      { code: "FZ", libelle: "Construction", etablissements: 288, salaries: 1691 },
      {
        code: "KZ",
        libelle: "Activités financières et d'assurance",
        etablissements: 216,
        salaries: 1426,
      },
      { code: "C1", libelle: "Industries agro-alimentaires", etablissements: 85, salaries: 1327 },
    ],
    infoCom: { etablissements: 101, salaries: 1159 },
    extras: {
      transports: { etablissements: 143, salaries: 3329 },
      agroalimentaire: { etablissements: 85, salaries: 1327 },
    },
  },
  institutions: [
    {
      nom: "Avignon Université",
      categorie: "universite",
      url: "https://univ-avignon.fr/en/?p=7208",
      role: "deux campus : Hannah Arendt (humanités et sciences sociales, centre-ville) et Jean-Henri Fabre (sciences et technologies, Agroparc)",
      consulteLe: "2026-12-03",
    },
    {
      nom: "Avignon Technopôle (Grand Avignon)",
      categorie: "technopole",
      url: "https://www.grandavignon.fr/sites/default/files/2019-07/dossier_de_presse_avignon_technopole.pdf",
      role: "technopôle rassemblant Agroparc, Aéroparc et un campus, lancé par le Grand Avignon avec la Région Sud, la Ville et la CCI",
      consulteLe: "2026-12-03",
    },
    {
      nom: "CCI de Vaucluse",
      categorie: "cci",
      url: "https://www.vaucluse.cci.fr/sites/g/files/mwbcuj1176/files/2022-10/Guide%20des%20services%20aux%20entreprises%20et%20aux%20territoires.pdf",
      role: "chambre dont le guide de services couvre création, reprise, numérique, commerce et innovation",
      consulteLe: "2026-12-03",
    },
  ],
  prose: {
    tissu:
      "Avignon compte 4 038 employeurs privés et 38 435 salariés au 31 décembre 2025, d’après l’Urssaf. Le commerce (945 établissements) et les services scientifiques et administratifs (745) ouvrent la liste, mais c’est la part privée de l’administration, de l’enseignement et de la santé qui emploie le plus : 7 645 salariés dans 407 établissements. L’hébergement et la restauration comptent 456 établissements. Les 85 établissements de l’agroalimentaire emploient 1 327 personnes, davantage par établissement que le commerce.",
    ecosysteme:
      "Avignon Université a deux campus : Hannah Arendt, en centre-ville, consacré aux humanités et aux sciences sociales, et Jean-Henri Fabre, à Agroparc, tourné vers les sciences et les technologies. Avignon Technopôle, lancé par le Grand Avignon avec la Région Sud, la Ville et la CCI, rassemble Agroparc, Aéroparc et un campus. La CCI de Vaucluse publie un guide de ses services aux entreprises : création, reprise, numérique, commerce, innovation. Nous n’avons aucun accord avec ces structures ; elles servent de repères.",
    zone: "Avignon est la commune centre du Grand Avignon, 199 932 habitants et 16 communes. L’agglomération enjambe le Rhône : Villeneuve-lès-Avignon et Les Angles sont gardoises, Le Pontet, Vedène et Morières-lès-Avignon vauclusiennes. Nous n’avons pas de local ici et nous nous déplaçons : audit de 2 à 4 h le matin, formation de 4 h l’après-midi pour 15 personnes au plus. Le Diagnostic IA, 45 minutes sans frais, précise le lieu et prépare la journée.",
  },
  faqLocale: [
    {
      q: "L’agroalimentaire compte-t-il à Avignon ?",
      a: "L’Urssaf recense 85 établissements d’industries agro-alimentaires à Avignon, pour 1 327 salariés (31 décembre 2025), et le campus Jean-Henri Fabre se trouve à Agroparc. Les chiffres montrent des établissements de bonne taille, pas des artisans isolés. Dans une unité de production, la Journée IA vise la partie administrative : commandes, relevés, comptes rendus.",
    },
    {
      q: "Une entreprise de Villeneuve-lès-Avignon ou du Pontet peut-elle réserver ?",
      a: "Oui : ces deux communes appartiennent au Grand Avignon, qui rassemble 16 communes de deux départements, le Gard et le Vaucluse. Il n’y a pas de bureau à Avignon ; audit et formation se déroulent chez vous, la formation étant limitée à 15 personnes. Le Diagnostic IA offert sert à choisir le lieu et la date.",
    },
    {
      q: "Les secteurs de la santé et de l’enseignement ont-ils leur place dans la Journée IA ?",
      a: "L’Urssaf compte 407 établissements privés d’administration, d’enseignement, de santé ou d’action sociale à Avignon, pour 7 645 salariés. Ils ont des besoins propres : comptes rendus, courriers, plannings. Nous partons de vos documents lors de l’audit, sans modèle préétabli, et sans traiter de données de patients ou d’élèves.",
    },
  ],
  identite: {
    consulteLe: "2026-12-03",
    paragraphes: [
      {
        texte:
          "Les murs du Palais des Papes, résidence pontificale du XIVᵉ siècle inscrite au patrimoine mondial de l’UNESCO, dominent la place où l’on se donne rendez-vous depuis longtemps ; on y traite encore des affaires en terrasse. Le pont Saint-Bénezet, celui de la chanson, a été construit à partir de 1177 puis remanié du XIVᵉ au XVIIᵉ siècle, et figure lui aussi à l’UNESCO.",
        sources: [
          "https://festival-avignon.com/fr/lieux/palais-des-papes-343345",
          "https://www.avignon.fr/fileadmin/Documents/images/Externe/jep17.pdf",
        ],
      },
      {
        texte:
          "En juillet, le Festival d’Avignon, né en 1947 dans la Cour d’honneur, change le rythme de la ville : sa 80ᵉ édition, du 4 au 25 juillet 2026, a occupé plus de 30 lieux de la ville et de ses environs, et mieux vaut caler ses rendez-vous avant, quand il reste des tables. À Villeneuve-lès-Avignon, commune voisine, Villeneuve en Scène se tenait du 8 au 21 juillet 2026. Le reste de l’année, la rue des Teinturiers, présentée par l’office de tourisme comme l’une des plus pittoresques, et les Halles de la place Pie, réputées pour leurs produits, servent de repères aux rencontres du matin.",
        sources: [
          "https://festival-avignon.com/fr/lieux/cour-d-honneur-du-palais-des-papes-1167/evenements",
          "https://avignon-tourisme.com/en/offres/80th-festival-davignon-avignon-en-4143469/",
          "https://avignon-tourisme.com/en/avignon-in-10-walks/",
          "https://avignon-tourisme.com/en/to-do-on-site/avignon-in-24-hours/",
          "https://www.avignon.fr/fileadmin/kiosque/avignons_28/avignon28.pdf",
          "https://avignon-tourisme.com/en/offres/festival-villeneuve-en-scene-villeneuve-les-avignon-en-4209413/",
        ],
      },
    ],
  },
};
