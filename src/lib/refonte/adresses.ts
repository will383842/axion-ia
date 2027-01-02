import type { PageRefonte } from "./pages";

/**
 * Adresse publique et libellé de chaque clé de `REFONTE.pages`, pour l'écran « Refonte du site » de la console.
 *
 * - `chemin` : toujours en `/fr`. Route à paramètre : un exemple réel tenu dans le code, sinon la page mère. Page à
 *   jeton, ou page servie hors de `/fr` : la page publique la plus proche, et le libellé le dit.
 * - `groupe` : clés qui doivent garder la même valeur (cf. les avertissements de `pages.ts`).
 * - `modifiable: false` : clé à ne jamais basculer depuis la console (page à jeton, porte des cas concrets, clé sans
 *   route…).
 *
 * Données seulement : ce fichier ne lit ni ne change aucun interrupteur. `satisfies` refuse à la compilation une clé
 * oubliée ou inconnue.
 */
export interface AdresseRefonte {
  readonly chemin: string;
  readonly libelle: string;
  readonly groupe?: string;
  readonly modifiable: boolean;
}

export const ADRESSES_REFONTE: Readonly<Record<PageRefonte, AdresseRefonte>> = {
  accueil: { chemin: "/fr", libelle: "Accueil", modifiable: true },
  "journee-ia": { chemin: "/fr/journee-ia", libelle: "Journée IA", modifiable: true },
  appel: { chemin: "/fr/appel", libelle: "Réserver un appel", modifiable: true },
  audit: { chemin: "/fr/audit", libelle: "Audit IA", modifiable: true },
  "audit-niveau": {
    chemin: "/fr/audit/cible",
    libelle: "Niveaux d'audit (exemple : audit ciblé)",
    modifiable: true,
  },
  "audit-demande": { chemin: "/fr/audit/demande", libelle: "Demande d'audit", modifiable: true },
  "prix-audit-ia": { chemin: "/fr/prix-audit-ia", libelle: "Prix d'un audit IA", modifiable: true },
  formations: { chemin: "/fr/formations", libelle: "Formations", modifiable: true },
  "formation-fiche": {
    chemin: "/fr/formations/ia-pour-les-equipes",
    libelle: "Fiches de formation (exemple)",
    modifiable: true,
  },
  coaching: { chemin: "/fr/un-a-un", libelle: "Coaching individuel", modifiable: true },
  "mise-en-place": { chemin: "/fr/implementation", libelle: "Mise en place", modifiable: true },
  "mise-en-place-fonction": {
    chemin: "/fr/implementation/par-fonction/service-client",
    libelle: "Mise en place par fonction (exemple : service client)",
    modifiable: true,
  },
  "mise-en-place-brique": {
    chemin: "/fr/implementation/agents",
    libelle: "Mise en place par brique (exemple : agents)",
    modifiable: true,
  },
  "mise-en-place-index": {
    chemin: "/fr/implementation/par-fonction",
    libelle: "Mise en place : listes par fonction et par techno",
    modifiable: true,
  },
  "sites-web": { chemin: "/fr/sites-web-augmentes", libelle: "Sites web", modifiable: true },
  "sites-web-gabarit": {
    chemin: "/fr/sites-web-augmentes/wordpress",
    libelle: "Sites web par sujet (exemple : WordPress)",
    modifiable: true,
  },
  "formations-metiers": {
    chemin: "/fr/formations/metiers",
    libelle: "Formations par métier",
    modifiable: true,
  },
  "formations-secteurs": {
    chemin: "/fr/formations/secteurs",
    libelle: "Formations par secteur",
    modifiable: true,
  },
  interventions: {
    chemin: "/fr/interventions/individuel",
    libelle: "Interventions pour dirigeants (exemple : individuel)",
    modifiable: true,
  },
  "interventions-demande": {
    chemin: "/fr/interventions/demande",
    libelle: "Demande d'intervention",
    modifiable: true,
  },
  tarifs: { chemin: "/fr/tarifs", libelle: "Tarifs", modifiable: true },
  "a-propos": { chemin: "/fr/a-propos", libelle: "À propos", modifiable: true },
  faq: { chemin: "/fr/faq", libelle: "FAQ", modifiable: true },
  "faq-thematique": {
    chemin: "/fr/faq/par-thematique",
    libelle: "FAQ par thématique",
    modifiable: true,
  },
  "faq-fiche": {
    chemin: "/fr/faq/securite-donnees-ia",
    libelle: "Fiches de la FAQ (exemple)",
    modifiable: true,
  },
  "ai-act": { chemin: "/fr/faq/ai-act-2026", libelle: "AI Act", modifiable: true },
  "guide-ia": { chemin: "/fr/guide-ia", libelle: "Guide IA", modifiable: true },
  simulateur: { chemin: "/fr/roi", libelle: "Simulateur de gains", modifiable: true },
  "simulateur-tunnel": {
    chemin: "/fr/simulateur",
    libelle: "Simulateur (parcours en étapes)",
    modifiable: true,
  },
  secteurs: { chemin: "/fr/secteurs", libelle: "Secteurs", modifiable: true },
  secteur: {
    chemin: "/fr/secteurs/juridique",
    libelle: "Pages de secteur (exemple : juridique)",
    modifiable: true,
  },
  "secteur-activite": {
    chemin: "/fr/secteurs",
    libelle: "Secteur et prestation (redirigées, lien vers les secteurs)",
    modifiable: true,
  },
  blog: { chemin: "/fr/blog", libelle: "Blog", modifiable: true },
  "blog-rubrique": { chemin: "/fr/blog/categorie", libelle: "Rubriques du blog", modifiable: true },
  "blog-facette": {
    chemin: "/fr/blog",
    libelle: "Blog par auteur, secteur, service ou taille (lien vers le blog)",
    modifiable: true,
  },
  "blog-article": {
    chemin: "/fr/blog",
    libelle: "Articles du blog (lien vers le blog)",
    modifiable: true,
  },
  glossaire: { chemin: "/fr/glossaire", libelle: "Glossaire", modifiable: true },
  "glossaire-fiche": {
    chemin: "/fr/glossaire",
    libelle: "Fiches du glossaire (lien vers le glossaire)",
    modifiable: true,
  },
  ressources: { chemin: "/fr/ressources", libelle: "Ressources", modifiable: true },
  barometre: {
    chemin: "/fr/ressources/barometre-ia-tpe-pme-2027",
    libelle: "Baromètre IA 2027",
    modifiable: true,
  },
  contact: { chemin: "/fr/contact", libelle: "Contact", modifiable: true },
  confirmation: { chemin: "/fr/confirmation", libelle: "Confirmation d'envoi", modifiable: true },
  recherche: { chemin: "/fr/recherche", libelle: "Recherche", modifiable: true },
  "ils-parlent-de-nous": {
    chemin: "/fr/ils-parlent-de-nous",
    libelle: "Ils parlent de nous",
    modifiable: true,
  },
  methodologie: { chemin: "/fr/methodologie", libelle: "Méthodologie", modifiable: true },
  transparence: { chemin: "/fr/transparence", libelle: "Transparence", modifiable: true },
  presse: { chemin: "/fr/presse", libelle: "Espace presse", modifiable: true },
  comparatifs: { chemin: "/fr/comparaisons", libelle: "Comparatifs", modifiable: true },
  "comparatif-fiche": {
    chemin: "/fr/comparaisons/fine-tuning-vs-rag",
    libelle: "Fiches de comparatif (exemple)",
    modifiable: true,
  },
  observatoire: { chemin: "/fr/observatoire-ia", libelle: "Observatoire IA", modifiable: true },
  implantations: { chemin: "/fr/implantations", libelle: "Implantations", modifiable: true },
  region: {
    chemin: "/fr/implantations/bretagne",
    libelle: "Pages de région (exemple : Bretagne)",
    modifiable: true,
  },
  ville: {
    chemin: "/fr/implantations/bretagne/rennes",
    libelle: "Pages de ville (exemple : Rennes)",
    modifiable: true,
  },
  "prestation-ville": {
    chemin: "/fr/audit/par-ville/lyon",
    libelle: "Prestation par ville (exemple : audit à Lyon)",
    modifiable: true,
  },
  legal: {
    chemin: "/fr/mentions-legales",
    libelle: "Pages légales (exemple : mentions légales)",
    modifiable: true,
  },
  aide: { chemin: "/fr/centre-aide", libelle: "Centre d'aide", modifiable: true },
  "aide-article": {
    chemin: "/fr/centre-aide",
    libelle: "Articles d'aide (lien vers le centre d'aide)",
    modifiable: true,
  },
  "plan-du-site": { chemin: "/fr/plan-du-site", libelle: "Plan du site", modifiable: true },
  erreur: { chemin: "/fr/page-introuvable", libelle: "Page d'erreur 404", modifiable: false },
  actualites: { chemin: "/fr/actualites", libelle: "Actualités", modifiable: true },
  actualite: {
    chemin: "/fr/actualites",
    libelle: "Fiches d'actualité (lien vers les actualités)",
    modifiable: true,
  },
  connaissances: { chemin: "/fr/connaissances", libelle: "Connaissances", modifiable: true },
  landing: {
    chemin: "/fr",
    libelle: "Landing générique (clé lue par aucune route, lien vers l'accueil)",
    modifiable: false,
  },
  "landing-apporteurs": {
    chemin: "/fr/devenir-commercial-ia",
    libelle: "Devenir apporteur d'affaires",
    modifiable: true,
  },
  "cas-usage-hub": {
    chemin: "/fr/ce-que-l-ia-fait",
    libelle: "Ce que l'IA fait",
    groupe: "cas-usage",
    modifiable: true,
  },
  "cas-usage": {
    chemin: "/fr/ce-que-l-ia-fait/trier-les-e-mails",
    libelle: "Cas d'usage (exemple : trier les e-mails)",
    groupe: "cas-usage",
    modifiable: true,
  },
  "cas-concrets": { chemin: "/fr/cas-concrets", libelle: "Cas concrets", modifiable: false },
  avis: { chemin: "/fr/avis", libelle: "Avis", modifiable: true },
  "avis-fiche": {
    chemin: "/fr/avis",
    libelle: "Fiches d'avis (lien vers les avis)",
    modifiable: true,
  },
  "avis-facette": {
    chemin: "/fr/avis",
    libelle: "Avis par service, secteur, ville ou département (lien vers les avis)",
    modifiable: true,
  },
  "avis-charte": { chemin: "/fr/avis/charte", libelle: "Charte des avis", modifiable: true },
  "avis-deposer": { chemin: "/fr/avis/deposer", libelle: "Déposer un avis", modifiable: true },
  "avis-donner": {
    chemin: "/fr/avis",
    libelle: "Donner un avis client (page à jeton, lien vers les avis)",
    modifiable: false,
  },
  "avis-collaborateur": {
    chemin: "/fr/avis",
    libelle: "Donner un avis collaborateur (page à jeton, lien vers les avis)",
    modifiable: false,
  },
  galerie: { chemin: "/fr/galerie", libelle: "Galerie", modifiable: true },
  "galerie-fiche": {
    chemin: "/fr/galerie",
    libelle: "Fiches de la galerie (lien vers la galerie)",
    modifiable: true,
  },
  guides: { chemin: "/fr/guides", libelle: "Guides", modifiable: true },
  guide: {
    chemin: "/fr/guides",
    libelle: "Fiches de guide (lien vers les guides)",
    modifiable: true,
  },
  "stack-ia": { chemin: "/fr/stack-ia", libelle: "Outils IA", modifiable: true },
  "stack-ia-outil": {
    chemin: "/fr/stack-ia/claude",
    libelle: "Fiches d'outil (exemple : Claude)",
    modifiable: true,
  },
  cartographie: { chemin: "/fr/cartographie", libelle: "Cartographie", modifiable: true },
  "equipe-hub": { chemin: "/fr/equipe", libelle: "Équipe", modifiable: true },
  "equipe-williams": {
    chemin: "/fr/equipe/williams",
    libelle: "Page du fondateur",
    modifiable: true,
  },
  "charte-editoriale": {
    chemin: "/fr/charte-editoriale",
    libelle: "Charte éditoriale",
    modifiable: true,
  },
  corrections: { chemin: "/fr/corrections", libelle: "Corrections", modifiable: true },
  accessibilite: { chemin: "/fr/accessibilite", libelle: "Accessibilité", modifiable: true },
  "sous-processeurs": {
    chemin: "/fr/sous-processeurs",
    libelle: "Sous-traitants de données",
    modifiable: true,
  },
  retrouvez: { chemin: "/fr/retrouvez", libelle: "Retrouvez Axion-IA.com", modifiable: true },
  affiches: { chemin: "/fr/affiches-ia", libelle: "Affiches et flyers", modifiable: true },
  "landing-annonce": {
    chemin: "/fr/indeed",
    libelle: "Landings d'annonce (exemple : Indeed)",
    modifiable: true,
  },
  "landing-tour": {
    chemin: "/fr/journee-ia",
    libelle: "Landing du Tour (servie hors de /fr, lien vers la Journée IA)",
    modifiable: true,
  },
  "landing-qr": {
    chemin: "/fr/retrouvez",
    libelle: "QR inactif ou inconnu (servie hors de /fr, lien vers Retrouvez)",
    modifiable: true,
  },
  "porte-formateur": {
    chemin: "/fr/espace-formateur/connexion",
    libelle: "Connexion de l'espace formateur",
    modifiable: true,
  },
  "espace-formateur": {
    chemin: "/fr/espace-formateur",
    libelle: "Espace formateur (accès par jeton)",
    modifiable: false,
  },
  "porte-apporteur": {
    chemin: "/fr/devenir-commercial-ia",
    libelle: "Porte de l'espace apporteur (servie hors de /fr, lien vers Devenir apporteur)",
    modifiable: true,
  },
  diagnostic: { chemin: "/fr/diagnostic", libelle: "Questionnaire de départ", modifiable: true },
  "demande-devis": { chemin: "/fr/demande-devis", libelle: "Demande de devis", modifiable: true },
  podcast: { chemin: "/fr/podcast", libelle: "Podcast", modifiable: true },
  "memo-isere": { chemin: "/fr/memo-isere", libelle: "Mémo Isère", modifiable: true },
  "visibilite-entreprise": {
    chemin: "/fr/visibilite-entreprise",
    libelle: "Visibilité de l'entreprise",
    modifiable: true,
  },
  "confirmation-newsletter": {
    chemin: "/fr/confirmation/newsletter",
    libelle: "Confirmation de la newsletter (page à jeton)",
    modifiable: false,
  },
  "questionnaire-barometre": {
    chemin: "/fr/questionnaire-barometre-ia-2027",
    libelle: "Questionnaire du Baromètre 2027",
    modifiable: true,
  },
  portail: { chemin: "/fr/portail/demander-acces", libelle: "Portail client", modifiable: false },
  "espace-ressources": {
    chemin: "/fr/espace-ressources/connexion",
    libelle: "Espace ressources (accès par jeton)",
    modifiable: false,
  },
  "espace-client": {
    chemin: "/fr/espace-client/demander-acces",
    libelle: "Espace client (accès par lien personnel)",
    modifiable: false,
  },
  "verifier-attestation": {
    chemin: "/fr",
    libelle: "Vérifier une attestation (page à jeton, lien vers l'accueil)",
    modifiable: false,
  },
  "questionnaire-client": {
    chemin: "/fr",
    libelle: "Questionnaire client (page à jeton, lien vers l'accueil)",
    modifiable: false,
  },
  desabonnement: {
    chemin: "/fr/desabonnement",
    libelle: "Désabonnement (page à jeton)",
    modifiable: false,
  },
  "mes-donnees": {
    chemin: "/fr/mes-donnees",
    libelle: "Mes données (données personnelles)",
    modifiable: false,
  },
  "vivier-opposition": {
    chemin: "/fr/vivier-opposition",
    libelle: "Opposition au vivier (page à jeton)",
    modifiable: false,
  },
  robot: { chemin: "/fr/robot", libelle: "Robot de collecte", modifiable: false },
  "pour-tpe": { chemin: "/fr/pour/tpe", libelle: "L'IA pour les TPE", modifiable: true },
  "pour-pme": { chemin: "/fr/pour/pme", libelle: "L'IA pour les PME", modifiable: true },
  "pour-associations": {
    chemin: "/fr/pour/associations",
    libelle: "L'IA pour les associations",
    modifiable: true,
  },
  "pour-administrations": {
    chemin: "/fr/pour/administrations",
    libelle: "L'IA pour les administrations",
    modifiable: true,
  },
  "pour-federations": {
    chemin: "/fr/pour/federations",
    libelle: "L'IA pour les fédérations",
    modifiable: true,
  },
  "appel-annuler": {
    chemin: "/fr/appel",
    libelle: "Annuler un appel (page à jeton, lien vers la réservation)",
    modifiable: false,
  },
  "appel-reporter": {
    chemin: "/fr/appel",
    libelle: "Reporter un appel (page à jeton, lien vers la réservation)",
    modifiable: false,
  },
  "presse-communique": {
    chemin: "/fr/presse/lancement-plateforme-axion-ia-2026",
    libelle: "Communiqués de presse (exemple)",
    modifiable: true,
  },
  "preferences-cookies": {
    chemin: "/fr/preferences-cookies",
    libelle: "Préférences cookies",
    modifiable: true,
  },
  carrieres: {
    chemin: "/fr/carrieres",
    libelle: "Carrières",
    groupe: "carrieres",
    modifiable: true,
  },
  "carriere-offre": {
    chemin: "/fr/carrieres",
    libelle: "Offres d'emploi (lien vers les carrières)",
    groupe: "carrieres",
    modifiable: true,
  },
  "carriere-postuler": {
    chemin: "/fr/carrieres",
    libelle: "Postuler à une offre (lien vers les carrières)",
    groupe: "candidature",
    modifiable: true,
  },
  "candidature-spontanee": {
    chemin: "/fr/carrieres/candidature-spontanee",
    libelle: "Candidature spontanée",
    groupe: "candidature",
    modifiable: true,
  },
  "carrieres-widget": {
    chemin: "/fr/carrieres/widget",
    libelle: "Widget des offres d'emploi",
    modifiable: true,
  },
  "carrieres-widget-builder": {
    chemin: "/fr/carrieres/widget-builder",
    libelle: "Créer un widget des offres",
    modifiable: true,
  },
  "completer-candidature": {
    chemin: "/fr/completer-ma-candidature",
    libelle: "Compléter ma candidature (page à jeton)",
    modifiable: false,
  },
  "candidature-supprimer": {
    chemin: "/fr/candidature/supprimer",
    libelle: "Supprimer ma candidature (page à jeton)",
    modifiable: false,
  },
  "apporteur-dossier": {
    chemin: "/fr/devenir-commercial-ia/candidature",
    libelle: "Candidature d'apporteur",
    modifiable: true,
  },
  "apporteur-commissions": {
    chemin: "/fr/apporteur-affaires/commissions",
    libelle: "Commissions des apporteurs",
    modifiable: true,
  },
  "apporteur-video": {
    chemin: "/fr/apporteur-affaires/video",
    libelle: "Vidéo pour les apporteurs",
    modifiable: true,
  },
  "apporteur-video-merci": {
    chemin: "/fr/apporteur-affaires/video/merci",
    libelle: "Vidéo apporteurs, étape suivante (page à jeton)",
    modifiable: false,
  },
  livres: { chemin: "/fr/livres", libelle: "Livres", groupe: "livres", modifiable: true },
  "livre-fiche": {
    chemin: "/fr/livres/le-second",
    libelle: "Fiches de livre (exemple : Le Second)",
    groupe: "livres",
    modifiable: true,
  },
  departement: {
    chemin: "/fr/implantations/bretagne/departement/35",
    libelle: "Pages de département (exemple : Ille-et-Vilaine)",
    modifiable: true,
  },
  catalogue: { chemin: "/fr/catalogue", libelle: "Catalogue", modifiable: true },
} satisfies Record<PageRefonte, AdresseRefonte>;

/** En-tête et pied du site : deux interrupteurs hors de `REFONTE.pages`, jamais modifiables depuis la console. */
export const CHASSIS_REFONTE = {
  header: { chemin: "/fr", libelle: "En-tête du site", modifiable: false },
  footer: { chemin: "/fr", libelle: "Pied du site", modifiable: false },
} as const satisfies Record<"header" | "footer", AdresseRefonte>;
