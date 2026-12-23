/**
 * Recettes de correction du moteur de diagnostic (fiche O4). TEXTE FIXE, PUR : rien n'est appliqué ici.
 * Classe A = correction automatique ; B = correction avec canari (une page témoin d'abord) ;
 * C = à valider par un humain avant tout changement.
 */

export type ClasseRecette = "A" | "B" | "C";

export const CAUSES_GOOGLE = [
  "explore_non_indexe",
  "detecte_non_indexe",
  "doublon_sans_canonique",
  "canonique_differente",
  "redirection",
  "introuvable_404",
  "soft_404",
  "bloquee_robots",
  "noindex",
  "erreur_serveur",
  "inconnue_google",
  "acces_refuse",
  "autre",
] as const;
export type CauseGoogle = (typeof CAUSES_GOOGLE)[number];

export const CAUSES_INTERNES = [
  "page_orpheline",
  "absente_du_plan",
  "contenu_mince",
  "titre_en_double",
  "description_en_double",
  // R10 (titres, descriptions ; ext. Google P2-google-7)
  "titre_absent",
  "description_absente",
  "titre_gabarit",
  "annee_perimee",
  "bourrage_mots_cles",
] as const;
export type CauseInterne = (typeof CAUSES_INTERNES)[number];

export type CauseDiagnostic = CauseGoogle | CauseInterne;

export interface Recette {
  readonly classe: ClasseRecette;
  readonly titre: string;
  readonly etapes: readonly string[];
}

export const LIBELLES_CAUSE: Readonly<Record<CauseDiagnostic, string>> = {
  explore_non_indexe: "Vue par Google, pas retenue",
  detecte_non_indexe: "Connue de Google, pas encore visitée",
  doublon_sans_canonique: "Doublon sans adresse canonique indiquée",
  canonique_differente: "Google a retenu une autre adresse canonique",
  redirection: "Page qui redirige",
  introuvable_404: "Page introuvable (404)",
  soft_404: "Fausse page d'erreur (soft 404)",
  bloquee_robots: "Bloquée par robots.txt",
  noindex: "Exclue par une balise noindex",
  erreur_serveur: "Erreur du serveur (5xx)",
  inconnue_google: "Adresse inconnue de Google",
  acces_refuse: "Accès refusé au robot (401, 403 ou autre 4xx)",
  autre: "Autre motif",
  page_orpheline: "Page orpheline (aucun lien interne)",
  absente_du_plan: "Absente du plan du site",
  contenu_mince: "Contenu trop mince",
  titre_en_double: "Titre en double",
  description_en_double: "Description en double",
  titre_absent: "Titre absent",
  description_absente: "Description absente",
  titre_gabarit: "Titre identique d'une page à l'autre, au nom de ville près",
  annee_perimee: "Année passée dans le titre",
  bourrage_mots_cles: "Même mot répété dans le titre ou le H1",
};

export const RECETTES: Readonly<Record<CauseDiagnostic, Recette>> = {
  explore_non_indexe: {
    classe: "C",
    titre: "Rendre la page plus utile avant de redemander l'indexation",
    etapes: [
      "Relire la page : apporte-t-elle une réponse que les pages voisines n'ont pas ?",
      "Étoffer ou fusionner avec une page proche si le sujet est le même.",
      "Ajouter des liens internes depuis des pages déjà indexées.",
      "Ne pas redemander l'indexation avant d'avoir changé le contenu.",
    ],
  },
  detecte_non_indexe: {
    classe: "B",
    titre: "Faciliter l'exploration, en commençant par un lot témoin",
    etapes: [
      "Ajouter des liens internes depuis des pages déjà indexées vers cette page.",
      "Vérifier que la page figure dans le plan du site.",
      "Contrôler que le serveur répond vite et sans erreur.",
      "Mesurer sur un lot témoin pendant quelques semaines avant d'étendre.",
    ],
  },
  doublon_sans_canonique: {
    classe: "B",
    titre: "Déclarer l'adresse canonique",
    etapes: [
      "Identifier la page de référence parmi les doublons.",
      "Ajouter la balise canonique vers cette page sur chaque doublon.",
      "Essayer sur une page témoin, puis étendre au reste du groupe.",
    ],
  },
  canonique_differente: {
    classe: "C",
    titre: "Comprendre pourquoi Google préfère une autre adresse",
    etapes: [
      "Comparer les deux pages : sont-elles vraiment équivalentes ?",
      "Si oui, aligner la balise canonique, les liens internes et le plan du site sur l'adresse voulue.",
      "Si non, différencier le contenu de la page écartée.",
      "Décision humaine : l'adresse à garder n'est pas devinable.",
    ],
  },
  redirection: {
    classe: "B",
    titre: "Retirer la page redirigée des liens et du plan du site",
    etapes: [
      "Remplacer les liens internes vers cette adresse par la destination finale.",
      "Retirer l'adresse du plan du site.",
      "Vérifier qu'il n'y a pas de chaîne ni de boucle de redirections.",
      "Appliquer sur une page témoin d'abord.",
    ],
  },
  introuvable_404: {
    classe: "C",
    titre: "Restaurer la page, rediriger ou laisser disparaître",
    etapes: [
      "Retrouver pourquoi la page a disparu.",
      "Si elle a un équivalent : redirection permanente vers lui (décision humaine).",
      "Sinon laisser le 404 et retirer les liens et l'entrée du plan du site.",
    ],
  },
  soft_404: {
    classe: "C",
    titre: "Faire répondre la page honnêtement",
    etapes: [
      "Si la page est vide ou « sans résultat » : renvoyer un vrai 404 ou la retirer.",
      "Si la page doit exister : lui donner un contenu réel.",
      "Vérifier le rendu vu par Google dans l'inspection d'adresse.",
    ],
  },
  bloquee_robots: {
    classe: "C",
    titre: "Lever ou confirmer le blocage robots.txt",
    etapes: [
      "Lire la règle de robots.txt qui touche cette adresse.",
      "Si le blocage est voulu : retirer l'adresse du plan du site et des liens.",
      "Sinon corriger la règle ; un changement de robots.txt se valide par un humain.",
    ],
  },
  noindex: {
    classe: "C",
    titre: "Retirer le noindex si la page doit être indexée",
    etapes: [
      "Chercher l'origine : balise meta ou en-tête HTTP.",
      "Si voulu : retirer l'adresse du plan du site.",
      "Sinon retirer le noindex, après validation humaine.",
    ],
  },
  erreur_serveur: {
    classe: "C",
    titre: "Corriger l'erreur côté serveur",
    etapes: [
      "Reproduire l'erreur et lire les journaux du serveur.",
      "Corriger, puis demander un nouveau contrôle de l'adresse.",
      "Vérifier que l'erreur n'est pas ponctuelle (mise en ligne, surcharge).",
    ],
  },
  inconnue_google: {
    classe: "B",
    titre: "Faire découvrir l'adresse à Google",
    etapes: [
      "Vérifier que la page existe, répond 200 et n'est ni noindex ni bloquée.",
      "L'ajouter au plan du site et y faire pointer des liens internes depuis des pages indexées.",
      "Demander l'indexation de quelques pages témoins avant d'étendre.",
    ],
  },
  acces_refuse: {
    classe: "C",
    titre: "Lever le blocage d'accès opposé au robot",
    etapes: [
      "Reproduire la requête en se présentant comme Googlebot : quel code revient (401, 403, autre 4xx) ?",
      "Chercher l'origine : pare-feu, protection anti-robots, authentification, règle du serveur.",
      "Si le blocage est voulu : retirer l'adresse du plan du site et des liens.",
      "Sinon autoriser le robot ; une règle de sécurité se change après validation humaine.",
    ],
  },
  autre: {
    classe: "C",
    titre: "Motif non reconnu : lecture humaine",
    etapes: [
      "Lire le motif brut dans la Search Console.",
      "Ne rien corriger tant que le motif n'est pas compris.",
    ],
  },
  page_orpheline: {
    classe: "B",
    titre: "Créer des liens internes vers la page",
    etapes: [
      "Choisir 2 à 3 pages proches déjà indexées.",
      "Y ajouter un lien avec un texte descriptif vers cette page.",
      "Commencer par un lot témoin, vérifier, puis étendre.",
    ],
  },
  absente_du_plan: {
    classe: "A",
    titre: "Ajouter la page au plan du site",
    etapes: [
      "Inclure l'adresse canonique dans le plan du site (sauf si la page est volontairement exclue).",
      "Vérifier qu'elle n'est ni noindex ni redirigée avant l'ajout.",
    ],
  },
  contenu_mince: {
    classe: "C",
    titre: "Étoffer, fusionner ou retirer",
    etapes: [
      "Décider : étoffer, fusionner avec une page proche, ou retirer.",
      "Ne pas allonger le texte sans y apporter d'information nouvelle.",
    ],
  },
  titre_en_double: {
    classe: "B",
    titre: "Donner un titre propre à chaque page",
    etapes: [
      "Réécrire le titre de chaque page du groupe selon son sujet précis.",
      "Essayer sur une page témoin, puis étendre.",
    ],
  },
  description_en_double: {
    classe: "B",
    titre: "Donner une description propre à chaque page",
    etapes: [
      "Réécrire la description de chaque page du groupe selon son contenu.",
      "Essayer sur une page témoin, puis étendre.",
    ],
  },
  titre_absent: {
    classe: "B",
    titre: "Donner un titre à la page",
    etapes: [
      "Trouver le gabarit qui n'émet pas de titre (souvent une page générée sans métadonnées).",
      "Écrire un titre propre au sujet de la page, sans répéter le nom du site.",
      "Corriger sur une page témoin, vérifier le titre servi, puis étendre au gabarit.",
    ],
  },
  description_absente: {
    classe: "B",
    titre: "Donner une description à la page",
    etapes: [
      "Trouver le gabarit qui n'émet pas de description.",
      "Résumer en une ou deux phrases ce que la page apporte, sans liste de mots-clés.",
      "Corriger sur une page témoin, puis étendre au gabarit.",
    ],
  },
  titre_gabarit: {
    classe: "B",
    titre: "Faire varier le titre selon ce que la page a de propre",
    etapes: [
      "Relever ce qui distingue vraiment chaque page du gabarit (offre locale, contenu, exemple propre).",
      "Mettre cette différence dans le titre, pas seulement le nom de la ville.",
      "Essayer sur un lot témoin, mesurer le taux de clic à 28 jours, puis étendre.",
    ],
  },
  annee_perimee: {
    classe: "B",
    titre: "Retirer ou mettre à jour l'année du titre",
    etapes: [
      "Vérifier si le contenu a été mis à jour : sinon, retirer l'année plutôt que la changer.",
      "Si l'année est utile, la tirer de la date de mise à jour réelle, jamais la fixer en dur.",
      "Corriger sur une page témoin, puis étendre.",
    ],
  },
  bourrage_mots_cles: {
    classe: "B",
    titre: "Écrire le titre pour un lecteur",
    etapes: [
      "Garder une seule occurrence du mot répété dans le titre et le H1.",
      "Décrire le sujet précis de la page en langage naturel.",
      "Corriger sur une page témoin, puis étendre au gabarit.",
    ],
  },
};

/** Recette « chute de trafic » (guide Google) : vérifier trois pistes, dans cet ordre. Rien d'automatique. */
export const RECETTE_CHUTE_TRAFIC: {
  readonly classe: ClasseRecette;
  readonly titre: string;
  readonly pistes: ReadonlyArray<Recette>;
} = {
  classe: "C",
  titre: "Chute de trafic : trouver la cause avant d'agir",
  pistes: [
    {
      classe: "C",
      titre: "Saisonnalité",
      etapes: [
        "Comparer avec la même période de l'an dernier, pas seulement avec la période précédente.",
        "Si la baisse revient chaque année à la même date : rien à corriger.",
      ],
    },
    {
      classe: "C",
      titre: "Mise à jour de Google",
      etapes: [
        "Comparer la date de début de la baisse au calendrier des mises à jour de Google.",
        "Si elles coïncident : ne pas modifier le site dans la précipitation ; attendre la fin du déploiement.",
        "Relire les pages touchées au regard des conseils de Google sur la qualité.",
      ],
    },
    {
      classe: "C",
      titre: "Apparence dans les résultats",
      etapes: [
        "Comparer impressions et clics : des impressions stables avec moins de clics pointent l'apparence.",
        "Vérifier titre, description et résultats enrichis affichés pour les pages touchées.",
        "Chercher aussi une nouveauté dans la page de résultats (bloc de réponse, résumé généré).",
      ],
    },
  ],
};
