/**
 * Établissements économiquement actifs par secteur, commune par commune : tableau « DEN T4 » du dossier complet de
 * l'INSEE, données 2024, relevé le 28/12/2026. Même tableau, même année et mêmes secteurs pour toutes les villes.
 * CHAMP (dit par l'INSEE sous le tableau) : établissements non agricoles d'unités légales marchandes et productives.
 * Ni l'agriculture, ni les administrations, écoles et hôpitaux publics n'y sont : toujours écrire « marchands ».
 * Aucun chiffre calculé ni estimé ici. Page source : `etablissementsInsee(slug).source`.
 * Pour mettre à jour : relire le tableau DEN T4 de chaque commune et changer `ANNEE_INSEE` en même temps.
 */
export const ANNEE_INSEE = 2024;

/** Ordre des colonnes du tableau (libellés de l'INSEE raccourcis pour la lecture). */
export const SECTEURS_INSEE = [
  "Industrie",
  "Construction",
  "Commerce, transports, hébergement et restauration",
  "Information et communication",
  "Finance et assurance",
  "Immobilier",
  "Services spécialisés, techniques et administratifs",
  "Administration, enseignement, santé et action sociale",
  "Autres services",
] as const;

export type SecteurInsee = (typeof SECTEURS_INSEE)[number];

interface LigneInsee {
  /** Code géographique de la commune. */
  commune: string;
  /** Tous secteurs du tableau réunis (marchand, non agricole). */
  total: number;
  /** Même ordre que `SECTEURS_INSEE`. */
  secteurs: ReadonlyArray<number>;
}

const LIGNES: Readonly<Record<string, LigneInsee>> = {
  "aix-en-provence": {
    commune: "13001",
    total: 25080,
    secteurs: [908, 1743, 5080, 1376, 1587, 1587, 6620, 4202, 1977],
  },
  amiens: {
    commune: "80021",
    total: 10433,
    secteurs: [484, 777, 2654, 393, 519, 479, 1887, 2212, 1028],
  },
  angers: {
    commune: "49007",
    total: 14921,
    secteurs: [565, 748, 3284, 703, 893, 903, 3297, 3016, 1512],
  },
  annecy: {
    commune: "74010",
    total: 18536,
    secteurs: [679, 2036, 3563, 732, 1017, 1356, 4252, 3074, 1827],
  },
  argenteuil: {
    commune: "95018",
    total: 8598,
    secteurs: [323, 1302, 2913, 671, 189, 243, 1575, 837, 545],
  },
  besancon: {
    commune: "25056",
    total: 10536,
    secteurs: [466, 610, 2391, 365, 571, 655, 1905, 2410, 1163],
  },
  bordeaux: {
    commune: "33063",
    total: 48239,
    secteurs: [1530, 2705, 9451, 2883, 3179, 2833, 13511, 7698, 4449],
  },
  "boulogne-billancourt": {
    commune: "92012",
    total: 21769,
    secteurs: [710, 1358, 3094, 2181, 1608, 1605, 7011, 2649, 1553],
  },
  brest: {
    commune: "29019",
    total: 10783,
    secteurs: [511, 820, 2447, 475, 553, 584, 2104, 2173, 1116],
  },
  caen: {
    commune: "14118",
    total: 11689,
    secteurs: [387, 682, 2613, 528, 732, 641, 2330, 2480, 1296],
  },
  "clermont-ferrand": {
    commune: "63113",
    total: 14409,
    secteurs: [631, 1046, 3745, 639, 748, 966, 2856, 2413, 1365],
  },
  dijon: {
    commune: "21231",
    total: 15724,
    secteurs: [600, 1021, 3615, 619, 934, 904, 3317, 3018, 1696],
  },
  grenoble: {
    commune: "38185",
    total: 18035,
    secteurs: [707, 1443, 3913, 1054, 687, 934, 4020, 3498, 1779],
  },
  "le-havre": {
    commune: "76351",
    total: 11344,
    secteurs: [581, 661, 3310, 331, 550, 498, 2121, 2041, 1251],
  },
  "le-mans": {
    commune: "72181",
    total: 11742,
    secteurs: [555, 695, 3010, 422, 746, 638, 2320, 2047, 1309],
  },
  lille: {
    commune: "59350",
    total: 29767,
    secteurs: [920, 1728, 7459, 2276, 1391, 1546, 7166, 4739, 2542],
  },
  limoges: {
    commune: "87085",
    total: 11400,
    secteurs: [597, 786, 3023, 325, 656, 666, 2023, 2183, 1141],
  },
  lyon: {
    commune: "69123",
    total: 83962,
    secteurs: [2783, 4088, 15567, 5898, 4911, 4945, 25167, 13489, 7114],
  },
  marseille: {
    commune: "13055",
    total: 99250,
    secteurs: [4129, 9058, 22563, 3967, 4730, 5059, 22526, 18839, 8379],
  },
  metz: {
    commune: "57463",
    total: 11673,
    secteurs: [450, 1129, 3039, 506, 607, 690, 2287, 1909, 1056],
  },
  montpellier: {
    commune: "34172",
    total: 41239,
    secteurs: [3443, 3951, 7829, 2432, 1544, 1803, 9427, 7312, 3498],
  },
  montreuil: {
    commune: "93048",
    total: 13633,
    secteurs: [538, 1239, 2901, 1257, 418, 364, 3508, 1529, 1879],
  },
  mulhouse: {
    commune: "68224",
    total: 8806,
    secteurs: [300, 964, 2380, 303, 404, 492, 1730, 1391, 842],
  },
  nancy: {
    commune: "54395",
    total: 11498,
    secteurs: [393, 516, 2832, 555, 693, 695, 2351, 2225, 1238],
  },
  nantes: {
    commune: "44109",
    total: 38568,
    secteurs: [1343, 1908, 6723, 2756, 2265, 2420, 10376, 6764, 4013],
  },
  nice: {
    commune: "06088",
    total: 52256,
    secteurs: [1488, 5617, 12659, 1893, 2128, 3511, 11932, 8249, 4779],
  },
  nimes: {
    commune: "30189",
    total: 16678,
    secteurs: [841, 1750, 3993, 471, 957, 873, 3407, 2879, 1507],
  },
  orleans: {
    commune: "45234",
    total: 10458,
    secteurs: [371, 766, 2532, 532, 579, 605, 2326, 1637, 1110],
  },
  paris: {
    commune: "75056",
    total: 560409,
    secteurs: [14741, 20927, 100103, 50504, 40865, 33557, 200060, 54837, 44815],
  },
  perpignan: {
    commune: "66136",
    total: 14000,
    secteurs: [570, 1388, 3927, 363, 707, 879, 2685, 2246, 1235],
  },
  reims: {
    commune: "51454",
    total: 15549,
    secteurs: [692, 1287, 4026, 552, 959, 805, 3117, 2655, 1456],
  },
  rennes: {
    commune: "35238",
    total: 25662,
    secteurs: [826, 1577, 4636, 1506, 1982, 1700, 6555, 4309, 2571],
  },
  rouen: {
    commune: "76540",
    total: 13254,
    secteurs: [501, 656, 3425, 576, 639, 774, 2781, 2579, 1323],
  },
  "saint-denis": {
    commune: "93066",
    total: 11833,
    secteurs: [394, 1412, 4351, 840, 339, 255, 2305, 1115, 822],
  },
  "saint-etienne": {
    commune: "42218",
    total: 15526,
    secteurs: [847, 1644, 3659, 551, 886, 1040, 3038, 2573, 1288],
  },
  strasbourg: {
    commune: "67482",
    total: 31668,
    secteurs: [1305, 1896, 6908, 1621, 1565, 1798, 7246, 6250, 3079],
  },
  toulon: {
    commune: "83137",
    total: 15625,
    secteurs: [618, 1889, 3563, 505, 575, 683, 3117, 3061, 1614],
  },
  toulouse: {
    commune: "31555",
    total: 61285,
    secteurs: [2312, 5536, 12019, 3739, 2860, 3162, 15034, 11127, 5496],
  },
  tours: {
    commune: "37261",
    total: 13980,
    secteurs: [522, 651, 3216, 668, 788, 910, 3044, 2619, 1562],
  },
  villeurbanne: {
    commune: "69266",
    total: 15559,
    secteurs: [597, 1360, 3466, 1269, 645, 559, 3787, 2527, 1349],
  },
};

export const VILLES_INSEE: ReadonlyArray<string> = Object.keys(LIGNES);

export interface EtablissementsVille {
  total: number;
  source: string;
  de: (secteur: SecteurInsee) => number;
}

/** Chiffres de la commune, ou `undefined` si elle n'a pas été relevée (la page n'affiche alors rien). */
export function etablissementsInsee(slug: string): EtablissementsVille | undefined {
  const l = Object.hasOwn(LIGNES, slug) ? LIGNES[slug] : undefined;
  if (!l) return undefined;
  return {
    total: l.total,
    source: `https://www.insee.fr/fr/statistiques/2011101?geo=COM-${l.commune}`,
    de: (secteur) => l.secteurs[SECTEURS_INSEE.indexOf(secteur)] ?? 0,
  };
}
