/**
 * Interrupteur de la refonte 2027 (header, footer et pages), posé À LA CONSTRUCTION.
 *
 * `"ancienne"` = le site actuel, seul visible du public. `"nouvelle"` = la version v2027.
 * Basculer = une PR d'une ligne (+ le délai d'une mise en ligne) ; revenir = la PR inverse.
 * Allumage groupe 1 (PR en brouillon) : header, footer, accueil, tarifs et journee-ia sont à `"nouvelle"` ;
 * toutes les autres clés restent à `"ancienne"` jusqu'aux groupes suivants.
 *
 * `pages` : une clé par page ou famille de pages refaites, TOUTES posées dès le socle (aucune PR de famille
 * n'a à toucher ce fichier). Lu par `choix.ts` (`pageNouvelle`).
 *
 * Aucun import, aucun cookie, aucun en-tête, aucune variable d'environnement : une page statique le reste.
 * L'aperçu admin passe par `draftMode()` (cf. `apercu.ts`).
 */
export const REFONTE = {
  header: "nouvelle",
  footer: "nouvelle",
  pages: {
    accueil: "nouvelle",
    "journee-ia": "nouvelle",
    appel: "nouvelle",
    audit: "nouvelle",
    "audit-niveau": "nouvelle",
    "audit-demande": "nouvelle",
    "prix-audit-ia": "nouvelle",
    formations: "nouvelle",
    "formation-fiche": "nouvelle",
    coaching: "nouvelle",
    "mise-en-place": "nouvelle",
    "mise-en-place-fonction": "nouvelle",
    "mise-en-place-brique": "nouvelle",
    "mise-en-place-index": "nouvelle",
    "sites-web": "nouvelle",
    "sites-web-gabarit": "nouvelle",
    "formations-metiers": "nouvelle",
    "formations-secteurs": "nouvelle",
    interventions: "nouvelle",
    "interventions-demande": "nouvelle",
    tarifs: "nouvelle",
    "a-propos": "nouvelle",
    faq: "nouvelle",
    "faq-thematique": "nouvelle",
    "faq-fiche": "nouvelle",
    "ai-act": "nouvelle",
    "guide-ia": "nouvelle",
    simulateur: "nouvelle",
    "simulateur-tunnel": "nouvelle",
    secteurs: "nouvelle",
    secteur: "nouvelle",
    "secteur-activite": "ancienne",
    blog: "nouvelle",
    "blog-rubrique": "nouvelle",
    "blog-facette": "nouvelle",
    "blog-article": "nouvelle",
    glossaire: "nouvelle",
    "glossaire-fiche": "nouvelle",
    ressources: "nouvelle",
    barometre: "nouvelle",
    contact: "nouvelle",
    confirmation: "nouvelle",
    recherche: "nouvelle",
    "ils-parlent-de-nous": "ancienne",
    // Lots 4-5 (toutes éteintes) :
    methodologie: "nouvelle",
    transparence: "nouvelle",
    presse: "nouvelle",
    comparatifs: "nouvelle",
    "comparatif-fiche": "nouvelle",
    observatoire: "nouvelle",
    implantations: "nouvelle",
    region: "nouvelle",
    ville: "nouvelle",
    "prestation-ville": "nouvelle",
    legal: "nouvelle",
    aide: "nouvelle",
    "aide-article": "nouvelle",
    "plan-du-site": "nouvelle",
    erreur: "nouvelle",
    actualites: "nouvelle",
    actualite: "nouvelle",
    connaissances: "nouvelle",
    // `landing` n'est lue par AUCUNE route : chaque landing a sa propre clé (`landing-apporteurs`, `landing-annonce`,
    // `landing-tour`, `landing-qr`). L'allumer ne changerait rien (test : tests/unit/refonte/landings-portes.spec.tsx).
    landing: "ancienne",
    "landing-apporteurs": "nouvelle",
    // ⚠ Ces deux clés DOIVENT avoir la même valeur : le hub lie les trois cas et chaque cas lie le hub. L'une allumée et
    // l'autre éteinte donnerait des liens internes en 404 (test : tests/unit/refonte/cas-usage-sitemap-plan.spec.ts).
    "cas-usage-hub": "nouvelle",
    "cas-usage": "nouvelle",
    // Cas concrets 2027 (hub, vues filtrées, pages de cas). Seuls les cas d'une vague publiée sont publics
    // (`src/lib/cas-concrets/vagues-config.ts`).
    "cas-concrets": "nouvelle",
    // Avis (lot 46) : une clé par famille de pages, toutes éteintes.
    avis: "nouvelle",
    "avis-fiche": "nouvelle",
    "avis-facette": "nouvelle",
    "avis-charte": "nouvelle",
    "avis-deposer": "nouvelle",
    "avis-donner": "nouvelle",
    "avis-collaborateur": "nouvelle",
    // Galerie, guides, outils IA et cartographie (lot B3, toutes éteintes) :
    galerie: "nouvelle",
    "galerie-fiche": "nouvelle",
    guides: "nouvelle",
    guide: "nouvelle",
    "stack-ia": "nouvelle",
    "stack-ia-outil": "nouvelle",
    cartographie: "nouvelle",
    // Équipe et carrières (éteintes) :
    "equipe-hub": "ancienne",
    // Qualité F (pages de confiance et de texte, toutes éteintes) :
    "equipe-williams": "ancienne",
    "charte-editoriale": "nouvelle",
    corrections: "nouvelle",
    accessibilite: "nouvelle",
    "sous-processeurs": "nouvelle",
    // « Retrouvez Axion-IA.com » (/fr/retrouvez) : la page répond 404 et sort du plan sans cette clé à « nouvelle ».
    retrouvez: "nouvelle",
    // Affiches et flyers (/fr/affiches-ia) ; contenu : `src/content/affiches.ts`.
    affiches: "nouvelle",
    // Landings d'annonce (/fr/indeed et /fr/leboncoin, allumées ensemble), du Tour (éteinte) et page d'un QR inactif
    // ou inconnu (lot 12, statut 404 gardé) ; portes des espaces formateur (lot 10) et apporteur (lot 11) :
    "landing-annonce": "nouvelle",
    "landing-tour": "ancienne",
    "landing-qr": "nouvelle",
    "porte-formateur": "nouvelle",
    // Espace formateur connecté (coquille : menu, en-tête, onglets ; éteinte) :
    "espace-formateur": "nouvelle",
    "porte-apporteur": "nouvelle",
    // Formulaires et pages isolées (B2, toutes éteintes) :
    diagnostic: "nouvelle",
    "demande-devis": "nouvelle",
    podcast: "nouvelle",
    "memo-isere": "nouvelle",
    "visibilite-entreprise": "nouvelle",
    "confirmation-newsletter": "nouvelle",
    "questionnaire-barometre": "nouvelle",
    // Espaces connectés et données personnelles (B4, toutes allumées ; pages privées, noindex) :
    // Allumage des pages à jeton ou à données personnelles (PR dédiée, noindex et contrôles de jeton inchangés) :
    //   espace-ressources, verifier-attestation, questionnaire-client, desabonnement, mes-donnees,
    //   vivier-opposition, appel-annuler, appel-reporter ; portail (portail stagiaire et signature) au lot 13.
    //   presse-communique : allumée au lot 8 ; un communiqué retiré redirige vers la salle de presse, jamais de 404 (#4357).
    portail: "nouvelle",
    "espace-ressources": "nouvelle",
    // Espace client entreprise (ADR 0086 ; née en v2027, aucune ancienne version). Cette clé n'ouvre RIEN : seul le
    // réglage `espace_client.actif`, éteint, fait répondre ses pages.
    "espace-client": "nouvelle",
    "verifier-attestation": "nouvelle",
    "questionnaire-client": "nouvelle",
    desabonnement: "nouvelle",
    "mes-donnees": "nouvelle",
    "vivier-opposition": "nouvelle",
    // Page du robot de collecte (noindex, née en v2027 : aucune ancienne version) :
    robot: "nouvelle",
    // Pages « L'IA pour <public> » (/fr/pour/<public>), éteintes (une clé par page) :
    "pour-tpe": "nouvelle",
    "pour-pme": "nouvelle",
    "pour-associations": "nouvelle",
    "pour-administrations": "nouvelle",
    "pour-federations": "nouvelle",
    // Lot C4 : écrans à jeton du rendez-vous, communiqué, préférences cookies (toutes éteintes) :
    "appel-annuler": "nouvelle",
    "appel-reporter": "nouvelle",
    "presse-communique": "nouvelle",
    "preferences-cookies": "nouvelle",
    // Allumage lot 4 : carrières et candidatures (#4427), puis apporteurs et départements (#4422).
    // ⚠ `carrieres` et `carriere-offre` vont ensemble (mêmes cartes d'offre), `carriere-postuler` et
    // `candidature-spontanee` aussi.
    carrieres: "nouvelle",
    "carriere-offre": "nouvelle",
    "carriere-postuler": "nouvelle",
    "candidature-spontanee": "nouvelle",
    "carrieres-widget": "nouvelle",
    "carrieres-widget-builder": "nouvelle",
    "completer-candidature": "nouvelle",
    "candidature-supprimer": "nouvelle",
    "apporteur-dossier": "nouvelle",
    "apporteur-commissions": "nouvelle",
    "apporteur-video": "nouvelle",
    "apporteur-video-merci": "nouvelle",
    // Livres : allumées ensemble au lot 9 (le hub lie chaque fiche).
    livres: "nouvelle",
    "livre-fiche": "nouvelle",
    departement: "nouvelle",
    // Catalogue 2027 en ligne (/fr/catalogue). Retour arrière : « ancienne » renvoie vers /fr/formations.
    catalogue: "nouvelle",
  },
} as const;

export type ChoixRefonte = "ancienne" | "nouvelle";

/** Clé d'une page (ou famille de pages) refaite. */
export type PageRefonte = keyof typeof REFONTE.pages;

/**
 * Vrai dès qu'une page est à « nouvelle » : la maquette est un site entier, une page v2027 ne s'affiche donc
 * jamais sous l'ancien en-tête ni l'ancien pied (menu, boutons et pied différents de la maquette). Tout à
 * « ancienne » : faux, rien ne change pour le public. Lu par `app/[locale]/layout.tsx`.
 */
export const UNE_PAGE_NOUVELLE: boolean = (Object.values(REFONTE.pages) as string[]).includes(
  "nouvelle",
);
