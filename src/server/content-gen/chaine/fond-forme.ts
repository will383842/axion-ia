/**
 * C44-1a : classement FOND / FORME des contrôles de la chaîne d'articles (code pur : aucun import,
 * ni base, ni réseau, ni horloge). Décision du propriétaire : seul le FOND bloque.
 *
 * FOND = (a) sujet sans matière réelle ; (b) erreur de marque « Axion-IA.com » ; (c) fait, chiffre,
 * client ou témoignage inventé ou sans source ; (d) contenu interdit ou à risque juridique ;
 * (e) prix contraire à `src/lib/pricing.ts`. Tout le reste est FORME. Au classement, dans le doute : FOND.
 * Pour un critère de la porte, la SEULE décision est celle de `contrat-porte.ts` (`CRITERES_FORME`,
 * `CRITERES_FOND`) : ce fichier la suit, sauf exceptions nommées dans `accord-des-deux-classements.spec.ts`.
 * Exécution : un code absent des deux listes fermées (CODES_FOND, CODES_FORME) vaut FORME, pour ne
 * jamais bloquer une publication sur un défaut de forme ; il est signalé par un `console.warn`
 * (une fois par code). Le test d'exhaustivité (`fond-forme.spec.ts`) échoue tant qu'un code émis par
 * la chaîne n'est dans aucune des deux listes : un code nouveau doit donc être classé avant la fusion.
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
 * dossier_sans_source    : FOND  (c) aucune source retenue : doute, relecture humaine
 * secteur_critique       : FOND  (d) secteur à risque juridique
 * prix_contraire_pricing : FOND  (e) prix différent de pricing.ts
 * cta_multiple           : FORME appel à l'action en trop, style
 * longueur_hors_fourchette : FORME nombre de mots
 * h2, h2_trop_peu, meta, meta_longueur, titre_trop_long : FORME présentation
 * faq_trop_courte        : FORME taille de la FAQ
 * plafond_atteint        : FORME limite de réécritures, pas un défaut
 * donnees_non_fiables, max_tokens, pause_turn, web_search, web_fetch : FORME incident technique
 * marque_non_normalisee  : FOND  (b) « Axion IA » au lieu de « Axion-IA.com » (texte non modifié)
 * marque_incomplete      : FOND  (b) nom de marque sans « .com » (avertissement, normalisé)
 * meta-titre-marque      : FOND  (b) marque dans le metaTitle, ajoutée par le gabarit
 * h1_marque_ou_separateur: FOND  (b) mélange marque ET séparateur « | » : classé FOND en bloc
 * conseil_faire_seul     : FOND  (d) promesse fausse (« faites-le vous-même »), contraire à la doctrine
 * part-recopiee          : FOND  (d) actualité qui recopie sa source
 * ancien-slogan          : FOND  (b) ancien slogan de marque retiré, repris dans un contenu neuf
 * html_coupe             : FOND  (a) section coupée net : son contenu a disparu, ou balise restée ouverte
 * affirmation_a_nuancer  : FORME phrase sans chiffre, loi, nom, prix ni promesse, jugée « à nuancer »
 * lien_non_testable      : FORME site vivant qui refuse les robots, page lue à la collecte : à ouvrir à la main
 * texte_incomplet        : FORME texte très court ou sans fin ; doute, relecture humaine obligatoire
 * question_sans_reponse  : FORME intertitre ou question vidés par les réparations ; doute, relecture humaine
 * sources_insuffisantes  : FOND  trop peu de sources liées, nommées ou utiles ; doute, l'approbation refuserait
 * contradiction_interne  : FOND  deux passages de l'article se contredisent ; doute, relecture humaine
 * conseils_de_verification_repetes : FOND plus de deux règles remplacées par un conseil ; doute, relecture humaine
 * annonce_non_tenue      : FORME « trois cas » suivis d'un autre nombre d'éléments, calendrier sans délai
 * faq_absente            : FORME article sans aucune question en fin de page
 * phrase_retiree         : FORME avis de la réparation mécanique, à lire par la personne qui relit
 * phrase_interne_retiree : FORME geste mécanique : phrase de coulisses retirée avant la porte
 * Le reste des codes (refus C4, barrières, SEO, titres) : voir CODES_FOND et CODES_FORME ci-dessous.
 *
 * -- Critères de la porte (B01-B17, `porte-qualite/criteres/`)
 * B01 : FOND  doctrine et marque, interdits de publication
 * B02 : FOND  faits chiffrés sourcés
 * B03 : FOND  prix et faits canoniques, pricing.ts
 * B04 : FOND  exactitude réglementaire, risque juridique
 * B05 : FORME intention déjà couverte, doublon de sujet
 * B06 : FOND  unicité sémantique : page quasi identique (code `doublon_semantique`)
 * B07 : FORME apport original (décision du 21/12 ; code `apport_absent`)
 * B08 : FORME réponse directe, présentation
 * B09 : FOND  sources externes primaires (doute) ; critère non branché, FORME au contrat
 * B10 : FORME un seul appel à l'action
 * B11 : FORME complétude de page ; ses causes « sources » et « titre interdit » sont du FOND
 * B11a, B11b, B11c : FORME structure des titres, réponse sous H1
 * B12 : FORME métadonnées ; leurs fautes de doctrine relèvent de B01
 * B13 : FORME maillage interne
 * B14 : FOND  auteur et dates honnêtes (doute)
 * B15 : FOND  texte caché, consigne aux modèles
 * B16 : FOND  relecture adverse, problèmes P0 et listes biaisées (doute) ; non branché, FORME au contrat
 * B17 : FORME coupe-circuit : un report, pas un défaut de contenu
 *
 * -- Notes GEO de la porte (G1-G8, `porte-qualite/criteres/geo.ts`) : signal, jamais bloquant
 * G1 : FORME part de titres de section en questions
 * G2 : FORME FAQ de 5 à 8 questions finissant par « ? »
 * G3 : FORME réponses de FAQ de 40 à 60 mots
 * G4 : FORME phrase de définition dans les 300 premiers mots
 * G5 : FORME chiffre sourcé sans année
 * G6 : FORME liste ou tableau absent
 * G7 : FORME actualité : date, source, acteur dans les 100 premiers mots
 * G8 : FORME réponse de 40 à 60 mots en tête de section
 */
export const CODES_FOND: ReadonlySet<string> = new Set([
  // Dossier fourni, mais trop peu de sources liées ou utilisées : B11 refusera à l'approbation.
  "sources_insuffisantes",
  "contradiction_interne",
  "conseils_de_verification_repetes",
  "dossier_sans_source",
  // Codes de problème des rôles
  "texte_cache",
  "html_interdit",
  "html_coupe",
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
  // Marque et doctrine
  "marque_non_normalisee",
  "marque_incomplete",
  "meta-titre-marque",
  "h1_marque_ou_separateur",
  "conseil_faire_seul",
  "ancien-slogan",
  // Refus C4 (codes-refus.ts)
  "pas_d_angle",
  "chiffre_retire",
  "generique",
  "date_ou_auteur",
  "lien_mort",
  "plagiat",
  // Code du critère B06 : FOND, comme lui.
  "doublon_semantique",
  // Barrières de publication et faits avant publication
  "aucun-fait-de-base",
  "chiffre-absent-extrait",
  "part-recopiee",
  "fidelite-kb",
  "fidelite-llm",
  "fact-check-claude",
  "journee-ia",
  "equipe-editoriale",
  "lien-hors-catalogue",
  "reprise-source-rss",
  "chiffre-sans-source-irreparable",
  "trop-de-phrases-retirees",
  "autorite-sans-source",
  // Refus de forçage sous le seuil
  "interdit",
  "faits",
  // Critères de la porte
  "B01",
  "B02",
  "B03",
  "B04",
  "B06",
  "B09",
  "B14",
  "B15",
  "B16",
]);

/** Liste fermée des codes de FORME connus (ne bloquent jamais). */
export const CODES_FORME: ReadonlySet<string> = new Set([
  "annonce_non_tenue",
  "faq_absente",
  "cta_multiple",
  // Avis laissé par la réparation mécanique (`reparation-fond.ts`) : le défaut n'est plus dans le texte.
  "phrase_retiree",
  // Geste mécanique (`branchement/reparation-mecanique.ts`) : phrase de coulisses retirée.
  "phrase_interne_retiree",
  // Texte très court ou sans fin : déposé avec un doute (relecture obligatoire), jamais jeté.
  "texte_incomplet",
  // Question vidée par les réparations : un doute (relecture obligatoire), jamais un abandon.
  "question_sans_reponse",
  // Avis du vérificateur : lien d'une source du dossier qui refuse les robots.
  "lien_non_testable",
  // Dossier sous l'objectif de sources : noté, l'article reste publiable.
  "peu_de_sources",
  // Avis du vérificateur : phrase anodine « à nuancer » (roles/nuance-sans-risque.ts).
  "affirmation_a_nuancer",
  "longueur_hors_fourchette",
  "h2",
  "h2_trop_peu",
  "meta",
  "meta_longueur",
  "titre_trop_long",
  "faq_trop_courte",
  "plafond_atteint",
  "donnees_non_fiables",
  "max_tokens",
  "pause_turn",
  "web_search",
  "web_fetch",
  "faq_reponse_longueur",
  "ordre_plan",
  "ouverture_absente",
  "ouverture_non_autonome",
  "redite",
  "section_dominante",
  "section_trop_courte",
  "reponse_directe_longueur",
  "intention_couverte",
  // Code du critère B07 : FORME, comme lui.
  "apport_absent",
  "doublon_plan",
  "intention_non_respectee",
  "non_actionnable",
  "appel_incoherent",
  "style",
  "structure_titres",
  "reponse_directe_absente",
  "coupe_circuit",
  "refus_humain",
  "panne_api",
  "autre",
  "h1_longueur",
  "h1_sans_mot_cle",
  "h2_doublon",
  "h2_egal_h1",
  "h2_generique",
  "h2_longueur",
  "h2_nombre",
  "motcle_exact_trop_present",
  "motcle_brut",
  "mot_cle_absent_reponse_directe",
  "mot_cle_absent_h2",
  "mot_cle_bourrage",
  "secondaires_insuffisants",
  "chiffre_sans_annee",
  "h2_peu_de_questions",
  "ni_liste_ni_tableau",
  "liens_internes_insuffisants",
  "mot_cle_trop_long",
  "section-indisponible",
  "sortie-tronquee",
  "h2-hors-plan",
  "soft-404",
  "accroche-trop-proche",
  "moins-de-850-mots",
  "lisibilite-v2",
  "image-hero",
  "porte-qualite",
  "lisibilite-paragraphes-longs",
  "lisibilite-phrases-longues",
  "lisibilite-sans-encadre",
  "meta-titre-longueur",
  "meta-titre-mot-cle",
  "meta-description-longueur",
  "h1-dans-le-corps",
  "residu-markdown",
  "h2-hors-bornes",
  "residu_markdown",
  "coverage_duplicate",
  "coverage_missing",
  "doublon_publie",
  "h2_count",
  "heading_level_skip",
  "lone_h3",
  "missing_h2",
  "multiple_h1",
  "question_hors_brief",
  "subheading_before_h2",
  "role",
  "confirmation",
  "motif",
  "score",
  "porte",
  "plafond",
  "B05",
  "B07",
  "B08",
  "B10",
  "B11",
  "B11a",
  "B11b",
  "B11c",
  "B12",
  "B13",
  "B17",
  "G1",
  "G2",
  "G3",
  "G4",
  "G5",
  "G6",
  "G7",
  "G8",
]);

const DEJA_SIGNALES = new Set<string>();

export function classerFondForme(code: string): "fond" | "forme" {
  if (CODES_FOND.has(code)) return "fond";
  if (!CODES_FORME.has(code) && !DEJA_SIGNALES.has(code)) {
    DEJA_SIGNALES.add(code);
    console.warn(`[fond-forme] code inconnu, classé FORME par défaut : « ${code} »`);
  }
  return "forme";
}

/** Vrai si aucun des codes n'est du fond (liste vide : vrai). */
export function tousForme(codes: readonly string[]): boolean {
  return codes.every((c) => classerFondForme(c) === "forme");
}
