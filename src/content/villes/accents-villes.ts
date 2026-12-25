/**
 * Accents oubliés dans les copies de ville saisies sans aucun accent (« apres validation », « sante »).
 * Ne touche que des mots dont la forme accentuée est la seule
 * employée dans le reste des copies ; les formes ambiguës (« adapte », « chiffre », « cote ») restent.
 */
const ACCENTUES =
  "accès activité activités adaptées adaptés adossée agglomération après artésienne augmentée augmentés auprès automatisée autoroutière aéronautique aéronautiques aéroport aéroportuaire balnéaire bordée bâtiment bénéficiaires bénéficiant bénéficie bénévoles béthunois béthunoise capacité carrière carrières chaîne chaînes château chèvre clientèle collectivités commerçante commerçants communauté complètent complétées comptabilité compétence configurés conformité contrôle coopératives créée célèbre célèbres céréalières côtier densité dernière diversifiée diversifiées données dopée dotée douanière décolletage départemental départementale détachées détail développement entourée entraînement entrepôt entrepôts entrée faïence fidélisation filière fondée forêt français française fromagère frontalière frontière fréquentation grâce génèrent gérants gérer gîtes horlogère hébergement hébergements hébergeurs héritage hôtel hôtelier hôteliers hôtellerie hôtels identité immobilière immédiate implantée indépendants ingénierie installées intégration intégrée journée laitière laitières libérales libéraux ligérien ligérienne lisière liée liées liés légère manufacturière maraîchage matières matériaux micromécanique millénaire minière musée musées mécaniciens mécanique mécaniques médecins médical médicaux médiéval médiévale médiévaux mémoire mémoriel métier métiers métro métropole météo numérique numérisation opérateurs orientées orléanais orléanaise paramédical paramédicaux pionnière pièces première premières prisée productivité proximité près préalable précision prédictif prédictive préfecture préparation présence prévision pâtissier périphérie périurbaine pétrochimie pétrochimique pêche pôle qualité renommée rivières récolte récoltes rédaction réel région réglementaire rénovation réservation réservations résidentiel résidentielle réunit réussi saisonnalité saisonnière santé située stratégique supérieur surnommée théâtre tournées transfrontalière transfrontalières traversée traçabilité tâches université vallée économie économique économiques écosystème église élargie élevage éleveurs énergétique équipements équipes établissements étangs étudiants événementielle événementiel événementiels céréalière immobilières réputée référents héberge métropolitain";

const sansAccent = (mot: string): string => mot.normalize("NFD").replace(/\p{M}/gu, "");
const TABLE = new Map(ACCENTUES.split(" ").map((m) => [sansAccent(m), m]));

/** Mot entier : ni morceau d'adresse, de jeton `{{price:…}}` ou de nom composé. */
const MOT = /(?<![\p{L}\p{N}\-/{_:.])[\p{L}]+(?![\p{L}\p{N}\-/}_])/gu;
/** « a » préposition, devant un lieu ou une locution (jamais après « il », « y », « qui »). */
const A_PREPOSITION =
  /(?<!\b(?:il|elle|on|y|qui) )\ba (?=\p{Lu}|partir |proximité |distance |gérer |\d+ ?(?:min|h\d*)\b)/gu;

const MAJUSCULES: ReadonlyMap<string, string> = new Map(
  "Implémentation Équipes Métropole Orléans Accès Aéroport Située"
    .split(" ")
    .map((m) => [sansAccent(m), m]),
);

/**
 * Formes ambiguës (« cite », « domine », « porte », « a ») : corrigées seulement dans des tournures
 * où une seule lecture est possible. Les noms propres ne sont pas touchés.
 */
const TOURNURES: ReadonlyArray<readonly [RegExp, string]> = [
  [/(?<=\b(?:[Aa]ccompagnement|[Dd]iagnostic) )personnalise(?![\p{L}])/gu, "personnalisé"],
  [/(?<=\b(?:[Aa]ccompagnement|[Dd]iagnostic) )adapte(?![\p{L}])/gu, "adapté"],
  [/(?<=(?:économique|economique) )domine(?= par )/gu, "dominé"],
  [/(?<=(?:économique|economique) )marque(?= par )/gu, "marqué"],
  [/(?<=(?:économique|economique) )compose(?= de )/gu, "composé"],
  [/(?<=[Dd]ynamisme )porte(?= par )/gu, "porté"],
  [/(?<=\best )structure(?= par )/gu, "structuré"],
  [/(?<=, )anime(?= par la )/gu, "animé"],
  [/(?<=PME )ancre(?= dans )/gu, "ancré"],
  [/(?<![\p{L}])(la|une|[Aa]ncienne) cite(?![\p{L}])/gu, "$1 cité"],
  [/(?<![\p{L}])Cite(?= (?:gallo|historique|médiévale|mediévale))/gu, "Cité"],
  [
    /(?<=(?:adapté|adaptée|adaptés|adaptées|lié|liée|liés|liées|services|intégrée|grâce) )a(?= (?:l['’]|la |une ))/gu,
    "à",
  ],
  [
    /(?<![\p{L}])a(?= l['’](?:est|ouest|artisan|atelier|office|exploitation|entrepôt|usine) ?)/gu,
    "à",
  ],
  [/(?<=Ville )a(?= forte )/gu, "à"],
  [/(?<=grâce )a(?= )/gu, "à"],
  [/(?<=(?:[Ss]ituée?|[Ii]nscrite?) )a(?= (?:l['’]|la ))/gu, "à"],
  [/(?<=(?:formats|formations) adaptée?s [^.]{0,120}, )a(?= (?:la |l['’]))/gu, "à"],
  [/(?<=(?:Geneve|Genève), )a(?= la frontière)/gu, "à"],
  [/(?<![\p{L}\-/])([Ss])ous-prefect(?=ure[ ,.)]|orale[ ,.)])/gu, "$1ous-préfect"],
  [/(?<![\p{L}\-/])Pole(?= économique)/gu, "Pôle"],
  [/(?<=(?:Geneve|Genève) )cote(?= français)/gu, "côté"],
];

function tournures(texte: string): string {
  return TOURNURES.reduce((t, [motif, forme]) => t.replace(motif, forme), texte);
}

/** Pré-filtre peu coûteux : des dizaines de milliers de textes n'ont rien à corriger. */
function aCorriger(texte: string): boolean {
  for (const mot of texte.match(/[A-Za-z]+/g) ?? [])
    if (TABLE.has(mot) || MAJUSCULES.has(mot)) return true;
  return false;
}

export function accentuer(texte: string): string {
  if (!texte.includes(" ")) return texte;
  return tournures(accentuerMots(texte));
}

function accentuerMots(texte: string): string {
  if (!aCorriger(texte)) return texte;
  const sortie = texte.replace(MOT, (mot) => TABLE.get(mot) ?? MAJUSCULES.get(mot) ?? mot);
  // « a » n'est corrigé que dans un texte qui avait perdu des accents.
  return sortie === texte ? texte : sortie.replace(A_PREPOSITION, "à ");
}
