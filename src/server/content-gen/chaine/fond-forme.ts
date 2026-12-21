/**
 * C44-1a : classement FOND / FORME des contrôles de la chaîne d'articles (code pur : aucun import,
 * ni base, ni réseau, ni horloge). Décision du propriétaire : seul le FOND bloque.
 *
 * FOND = (a) sujet sans matière réelle ; (b) erreur de marque « Axion-IA.com » ; (c) fait, chiffre,
 * client ou témoignage inventé ou sans source ; (d) contenu interdit ou à risque juridique ;
 * (e) prix contraire à `src/lib/pricing.ts`. Tout le reste est FORME. Dans le doute : FOND.
 * Un code inconnu vaut FORME.
 *
 * Une ligne par code (classement : raison) :
 *
 * -- Codes de problème des rôles (`roles/commun.ts`, PROBLEMES_GRAVES et voisins)
 * texte_cache            : FOND  (d) texte invisible ou consigne aux modèles
 * html_interdit          : FOND  (d) balise ou HTML interdit
 * relu_sans_relecture    : FOND  (c) « relu par » sans relecture réelle
 * etiquette_diagnostic   : FOND  (c) étiquette de diagnostic inventée
 * chiffre_hors_dossier   : FOND  (c) chiffre absent du dossier fourni
 * chiffre_sans_source    : FOND  (c) chiffre sans source
 * lien_non_autorise      : FOND  (d) lien inventé ou hors liste
 * faq_question_inventee  : FOND  (c) question de FAQ inventée
 * regle_de_marque        : FOND  (b) règle de marque, prix, promesse interdite
 * fait_non_source        : FOND  (c) fait sans source
 * pas_de_matiere         : FOND  (a) sujet sans matière réelle
 * dossier_insuffisant    : FOND  (a) dossier trop mince pour écrire
 * doctrine               : FOND  (d) doctrine et communication interdites
 * secteur_critique       : FOND  (d) secteur à risque juridique
 * prix_contraire_pricing : FOND  (e) prix différent de pricing.ts
 * cta_multiple           : FORME appel à l'action en trop, style
 * longueur_hors_fourchette : FORME nombre de mots
 * h2, h2_trop_peu, meta, meta_longueur, titre_trop_long : FORME présentation
 * faq_trop_courte        : FORME taille de la FAQ
 * plafond_atteint        : FORME limite de réécritures, pas un défaut
 * donnees_non_fiables, max_tokens, pause_turn, web_search, web_fetch : FORME incident technique
 *
 * -- Critères de la porte (B01-B17, `porte-qualite/criteres/`)
 * B01 : FOND  doctrine et marque, interdits de publication
 * B02 : FOND  faits chiffrés sourcés
 * B03 : FOND  prix et faits canoniques, pricing.ts
 * B04 : FOND  exactitude réglementaire, risque juridique
 * B05 : FORME intention déjà couverte, doublon de sujet
 * B06 : FORME unicité sémantique, doublon
 * B07 : FOND  apport original : matière réelle (doute)
 * B08 : FORME réponse directe, présentation
 * B09 : FOND  sources externes primaires (doute)
 * B10 : FORME un seul appel à l'action
 * B11 : FORME complétude de page ; ses causes « sources » et « titre interdit » sont du FOND
 * B11a, B11b, B11c : FORME structure des titres, réponse sous H1
 * B12 : FORME métadonnées ; leurs fautes de doctrine relèvent de B01
 * B13 : FORME maillage interne
 * B14 : FOND  auteur et dates honnêtes (doute)
 * B15 : FOND  texte caché, consigne aux modèles
 * B16 : FOND  relecture adverse, problèmes P0 et listes biaisées (doute)
 * B17 : FORME coupe-circuit : un report, pas un défaut de contenu
 */
export const CODES_FOND: ReadonlySet<string> = new Set([
  // Codes de problème des rôles
  "texte_cache",
  "html_interdit",
  "relu_sans_relecture",
  "etiquette_diagnostic",
  "chiffre_hors_dossier",
  "chiffre_sans_source",
  "lien_non_autorise",
  "faq_question_inventee",
  "regle_de_marque",
  "fait_non_source",
  "pas_de_matiere",
  "dossier_insuffisant",
  "doctrine",
  "secteur_critique",
  "prix_contraire_pricing",
  // Critères de la porte
  "B01",
  "B02",
  "B03",
  "B04",
  "B07",
  "B09",
  "B14",
  "B15",
  "B16",
]);

export function classerFondForme(code: string): "fond" | "forme" {
  return CODES_FOND.has(code) ? "fond" : "forme";
}

/** Vrai si aucun des codes n'est du fond (liste vide : vrai). */
export function tousForme(codes: readonly string[]): boolean {
  return codes.every((c) => classerFondForme(c) === "forme");
}
