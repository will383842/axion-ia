/**
 * Accents oubliés dans les copies de ville saisies sans aucun accent (« apres validation », « sante »).
 * Ne touche que des mots dont la forme accentuée est la seule
 * employée dans le reste des copies ; les formes ambiguës (« adapte », « chiffre », « cote ») restent.
 */
const ACCENTUES =
  "accès activité activités adaptées adaptés adossée agglomération après artésienne augmentée augmentés auprès automatisée autoroutière aéronautique aéronautiques aéroport aéroportuaire balnéaire bordée bâtiment bénéficiaires bénéficiant bénéficie bénévoles béthunois béthunoise capacité carrière carrières chaîne chaînes château chèvre clientèle collectivités commerçante commerçants communauté complètent complétées comptabilité compétence configurés conformité contrôle coopératives créée célèbre célèbres céréalières côtier densité dernière diversifiée diversifiées données dopée dotée douanière décolletage départemental départementale détachées détail développement entourée entraînement entrepôt entrepôts entrée faïence fidélisation filière fondée forêt français française fromagère frontalière frontière fréquentation grâce génèrent gérants gérer gîtes horlogère hébergement hébergements hébergeurs héritage hôtel hôtelier hôteliers hôtellerie hôtels identité immobilière immédiate implantée indépendants ingénierie installées intégration intégrée journée laitière laitières libérales libéraux ligérien ligérienne lisière liée liées liés légère manufacturière maraîchage matières matériaux micromécanique millénaire minière musée musées mécaniciens mécanique mécaniques médecins médical médicaux médiéval médiévale médiévaux mémoire mémoriel métier métiers métro métropole météo numérique numérisation opérateurs orientées orléanais orléanaise paramédical paramédicaux pionnière pièces première premières prisée productivité proximité près préalable précision prédictif prédictive préfecture préparation présence prévision pâtissier périphérie périurbaine pétrochimie pétrochimique pêche pôle qualité renommée rivières récolte récoltes rédaction réel région réglementaire rénovation réservation réservations résidentiel résidentielle réunit réussi saisonnalité saisonnière santé située stratégique supérieur surnommée théâtre tournées transfrontalière transfrontalières traversée traçabilité tâches université vallée économie économique économiques écosystème église élargie élevage éleveurs énergétique équipements équipes établissements étangs étudiants événementielle";

const sansAccent = (mot: string): string => mot.normalize("NFD").replace(/\p{M}/gu, "");
const TABLE = new Map(ACCENTUES.split(" ").map((m) => [sansAccent(m), m]));

/** Mot entier : ni morceau d'adresse, de jeton `{{price:…}}` ou de nom composé. */
const MOT = /(?<![\p{L}\p{N}\-/{_:.])[\p{L}]+(?![\p{L}\p{N}\-/}_])/gu;
/** « a » préposition, devant un lieu ou une locution (jamais après « il », « y », « qui »). */
const A_PREPOSITION =
  /(?<!\b(?:il|elle|on|y|qui) )\ba (?=\p{Lu}|partir |proximité |distance |gérer |\d+ ?(?:min|h\d*)\b)/gu;

const MAJUSCULES: ReadonlyMap<string, string> = new Map(
  "Implémentation Équipes Métropole Orléans Accès Aéroport"
    .split(" ")
    .map((m) => [sansAccent(m), m]),
);

/** Pré-filtre peu coûteux : des dizaines de milliers de textes n'ont rien à corriger. */
function aCorriger(texte: string): boolean {
  for (const mot of texte.match(/[A-Za-z]+/g) ?? [])
    if (TABLE.has(mot) || MAJUSCULES.has(mot)) return true;
  return false;
}

export function accentuer(texte: string): string {
  if (!texte.includes(" ") || !aCorriger(texte)) return texte;
  const sortie = texte.replace(MOT, (mot) => TABLE.get(mot) ?? MAJUSCULES.get(mot) ?? mot);
  // « a » n'est corrigé que dans un texte qui avait perdu des accents.
  return sortie === texte ? texte : sortie.replace(A_PREPOSITION, "à ");
}
