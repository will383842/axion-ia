# R37 · Pilotage SEO : les interrupteurs, un par un

Ce document dit, pour chaque interrupteur du pilotage SEO, ce qu'il allume, où il se pose,
ce qu'il faut avoir avant, et dans quel ordre les allumer.

Règles qui valent pour **tous** :

- Un interrupteur n'est allumé que par la valeur exacte `true`. Tout le reste (`1`, `TRUE`,
  vide, absent) veut dire « éteint ». Il est lu au moment où la tâche tourne.
- Tous sont **éteints par défaut**. Une tâche éteinte « saute » : elle ne lit rien, n'appelle
  rien, n'écrit rien.
- Presque toutes les tâches du worker ne tournent que si `CONTENT_PILOTAGE_SEO` est aussi
  `true` sur le worker. Sans lui, les autres interrupteurs ne font rien.
- Les interrupteurs se posent avec le workflow `coolify-drapeau.yml` (liste fermée de clés,
  valeur `true` ou `false`). Il ne sert jamais à poser un secret. Il redéploie l'application
  visée : un simple « Restart » ne recharge pas les variables.
- Les clés et jetons (Search Console, Cloudflare, Bing, Plausible, Sentry, IndexNow…) ne se
  posent **pas** ici : voir `coolify-poser-variable.yml`, et `coolify-lire-drapeaux.yml`
  pour vérifier leur présence sans rien afficher.

## Tableau

« Mesure » = la tâche lit et note le résultat dans la base d'Axion IA, sans rien changer sur
le site ni envoyer à l'extérieur. « Écriture externe » = elle envoie quelque chose hors de la base.

| Interrupteur | Où (cible) | Ce que ça allume | Type | Prérequis (en plus de `CONTENT_PILOTAGE_SEO`) | Quand ça tourne (Paris) |
| --- | --- | --- | --- | --- | --- |
| `CONTENT_PILOTAGE_SEO` | les-deux | La file `seo-pilotage` du worker et l'écran de la console | Mesure | Base à jour (migrations du pilotage) | Selon chaque tâche |
| `CITABILITE_ENABLED` | les-deux | Note de citabilité de chaque page indexable | Mesure | Aucun | Lundi 11 h 37 |
| `BING_RELEVE_ENABLED` | les-deux | Relevé Bing (impressions, clics, position par page) | Mesure | `BING_WMT_API_KEY` sur le worker | Lundi 08 h 37 |
| `MAJ_ARTICLES_OPPORTUNITES` | les-deux | Propositions de mise à jour d'articles, à valider à l'écran | Mesure (ne publie rien) | `MAJ_ARTICLES_ACTIVE=true` aussi | Lundi 10 h 47 |
| `GSC_TYPES_ENABLED` | worker | Import Search Console des types image, vidéo, Discover, Actualités | Mesure | Accès Search Console (`GSC_OAUTH_*`, `GSC_PROPERTY_URL`) | Tous les jours 07 h 17 |
| `GSC_APPARENCES_ENABLED` | worker | Relevé des « apparences dans les résultats » (90 jours) | Mesure | Accès Search Console | Mardi 07 h 27 |
| `GSC_MARQUE_OFFICIELLE_ENABLED` | worker | Étalonne la part « marque » sur le classement officiel de la Search Console (28 jours) et mesure l'écart avec l'heuristique ; sans volume suffisant : « indisponible pour la propriété » | Mesure | Accès Search Console | Mercredi 07 h 37 |
| `HOTE_ENABLED` | worker | Contrôle de l'hôte : robots.txt servi, DNS, TLS, redirections, propriété Search Console | Mesure (lecture seule) | Accès Search Console pour la propriété | Tous les jours 07 h 27 |
| `EXPLORATION_MAISON_ENABLED` | worker | Statistiques d'exploration par les robots (robot × code HTTP, 3 jours) | Mesure | `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ZONE_ID` | Tous les jours 07 h 37 |
| `EXPLORATION_DOSSIERS_ENABLED` | worker | Exploration par dossier du site ; **propose** des retouches de robots.txt, ne le modifie jamais | Mesure | `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ZONE_ID` | Lundi 07 h 57 |
| `EXPLORATION_STATS_GSC_ENABLED` | worker | H12 : lit l'export CSV « Statistiques d'exploration » de la Search Console ; alerte si les demandes baissent de plus de 30 % (7 j contre 7 j) | Mesure + alerte | `EXPLORATION_GSC_CSV` (chemin du CSV déposé à la main sur le worker) ; l'alerte part si `CONTENT_PILOTAGE_ALERTES` est allumé | Lundi 08 h 07 |
| `TENDANCES_INDEXATION_ENABLED` | worker | Historique des sitemaps et des motifs d'exclusion ; alerte si un motif grossit de plus de 20 % | Mesure | Accès Search Console ; pages inspectées déjà en base | Lundi 08 h 17 |
| `SEO_ALERTES_TELEGRAM_ENABLED` | worker | Alertes GRAVES du pilotage SEO (robots.txt changé, …) : un message de plus dans le groupe Telegram « système », en plus du courriel ; ÉTEINT par défaut | Alerte | `CONTENT_PILOTAGE_ALERTES` allumé (sinon aucune alerte n'est détectée) | Avec la tâche des alertes |
| `SEO_ROBOTS_DIFF_ENABLED` | worker | Détecteur robots.txt (O1-r) : compare le fichier servi à celui de la veille et vérifie qu'aucune adresse du plan n'est interdite à Googlebot ; alerte GRAVE ; lecture seule | Alerte | `CONTENT_PILOTAGE_ALERTES` allumé ; `SEO_ALERTES_TELEGRAM_ENABLED` pour Telegram | Avec la tâche des alertes |
| `SEO_ALERTES_VALEUR_ENABLED` | worker | Alertes de VALEUR du pilotage SEO (motif d'exclusion +20 % et +50 adresses, 404 en hausse de 30 %, gabarit −30 % des clics) avec l'intervalle de SHA ; alimente le feu « Valeurs » de l'onglet Santé ; ÉTEINT par défaut | Alerte | `CONTENT_PILOTAGE_ALERTES` allumé | Avec la tâche des alertes |
| `SEO_SONDES_ENABLED` | worker | Sondes hors API : Web Vitals (CrUX), Safe Browsing, HTTPS, vidéo | Mesure | Clés `CRUX_API_KEY`, `SAFE_BROWSING_API_KEY` (absente = « indisponible ») | Mardi 09 h 07 |
| `SOURCES_SITE_ENABLED` | worker | Visites par page (Plausible) et erreurs par chemin public (Sentry) | Mesure | `PLAUSIBLE_*` et `SENTRY_*` (absente = « indisponible ») | Tous les jours 09 h 57 |
| `CONTROLE_IMAGES_ENABLED` | worker | Contrôle des images des pages et des aperçus de partage (20 familles de pages) ; n'écrit aucune métadonnée | Mesure | Aucun | Lundi 12 h 07 |
| `LIENS_PILOTAGE_ENABLED` | worker | Liens internes (pages orphelines, profondeur), liens entrants Bing, CSV Search Console déposé | Mesure | `BING_WMT_API_KEY` pour les liens entrants | 1er du mois 11 h 37 |
| `GSC_SITEMAPS_LECTURE_ENABLED` | **site** | La console lit la liste des sitemaps déclarés dans Search Console | Mesure (appel à Google en lecture) | Accès Search Console sur le **site** | À l'ouverture de l'écran |
| `SEO_IMPORT_GSC_ENABLED` | **site** | Dépôt d'un export « Pages » de la Search Console (zip ou csv) dans l'onglet Google : motifs d'exclusion par jour et adresses de l'inventaire (V2-5) ; aucun appel à Google | Mesure (dépôt humain) | Migration M1 passée (table absente : « indisponible ») | À chaque dépôt (geste humain) |
| `CONTENT_PILOTAGE_ALERTES` | worker | **E-mail** groupé des problèmes sérieux, au destinataire du rapport hebdomadaire | **Écriture externe** (e-mail) | Messagerie en service ; Redis | Toutes les 6 h |
| `INDEXATION_CANONIQUE_ALERT_ENABLED` | worker | **Alerte Telegram** « canonique divergente » après l'inspection d'URL | **Écriture externe** (Telegram) | Inspection d'URL en service ; bot Telegram | À chaque inspection |
| `CONTROLE_PUBLICATION_ENABLED` | worker | V5-1 : ~60 s après CHAQUE publication (article, actualité, connaissance, Q&R, fiche équipe, vidéo, épingle, image de la banque), contrôle de la page : 200, robots, canonique, JSON-LD, présence dans le bon plan ; **alerte Telegram** au premier écart (une par page et par 24 h) | **Écriture externe** (Telegram) | Bot Telegram ; journal `seo:controle-publication` | ~60 s après la publication |
| `SOURCES_SITE_INDEXNOW_ENABLED` | worker | **Signale à IndexNow** les pages modifiées par le pilotage (curseur, borné) | **Écriture externe** (IndexNow) | `SOURCES_SITE_ENABLED=true` ; `INDEXNOW_KEY` | Avec `sources-site` |
| `SEO_COHERENCE_PLAN_ENABLED` | worker | Contrôle quotidien de 100 % des URL du plan (200, noindex, canonique, redirection, robots.txt) + liens internes cassés ; alerte Telegram « nouvelle incohérence » ; état `seo:coherence-plan` | Mesure (lecture du site public, débit borné : 2 requêtes en parallèle) | Aucun | Tous les jours 02 h 12 à 06 h 12 (reprise au curseur) |
| `SEO_BATTEMENT_ENABLED` | worker | Battement de cœur : écrit un passage par tâche (hash Redis `seo:passages`) et alerte Telegram « tâche allumée sans passage depuis 2 cadences » | Mesure (aucune écriture en base) | Aucun | Toutes les heures (minute 23) |
| `SEO_EMPREINTES_ENABLED` | worker | Dates de modification RÉELLES (V2-6) : empreinte du texte principal de chaque page lue par le contrôle du plan ; la date ne change qu'après deux relevés identiques ; garde « changement de gabarit » | Mesure (aucune requête de plus, écrit `seo_pages_empreintes`) | `SEO_COHERENCE_PLAN_ENABLED=true` (la tâche vit dans ce contrôle) ; migration M1 passée (table absente : sautée) | Avec `coherence-plan` (02 h 12 à 06 h 12) |
| `SEO_INVENTAIRE_ENABLED` | worker | Inventaire des adresses connues de Google (V2-4) : une ligne par adresse (plan, routes, Search Analytics sur 16 mois), avec ce qu'on en attend ; aucune suppression | Mesure (aucun appel à Google) | `CONTENT_PILOTAGE_SEO` ; migration M1 passée (table absente : la tâche saute) | Tous les jours 06 h 52 |
| `PROSPECTS_OBJECTIFS_ENABLED` | worker | G1 : conversions par page d'arrivée × objectif (2 requêtes Plausible de plus par passage de `sources-site`) ; carte « Prospects » de l'onglet Prospects | Mesure | `SOURCES_SITE_ENABLED=true` ; `PLAUSIBLE_*` ; liste `PLAUSIBLE_GOALS` (noms d'objectifs séparés par des virgules). Se pose par `coolify-drapeau.yml`, cible `worker` seulement | Avec `sources-site` |
| `EXPLORATION_SONDEUR_ROBOTS_ENABLED` | worker | Sondeur des robots : journal Caddy, TTFB d'un échantillon de pages, empreinte de robots.txt | Mesure + alerte | Journal Caddy `EXPLORATION_CADDY_LOG` facultatif | Tous les jours 07 h 47 |
| `EXPLORATION_HORAIRE_ENABLED` | worker | Lecture horaire Cloudflare Analytics (5xx, 404, cache, robots) | Mesure (lecture seule) | Code : `seo/p-obs-6-suite` ; `CLOUDFLARE_ANALYTICS_TOKEN` et zone | Toutes les heures, minute 19 |
| `SEO_MESURE_PR_ENABLED` | worker | Mesure avant/après des PR de code SEO à J+7, J+14, J+28 | Mesure (alerte si « nuisible ») | Code : `seo/p-mesure-8` ; `SEO_JOURNAL_DEPLOIEMENTS_ENABLED` ; `GITHUB_READ_TOKEN` facultatif | Avec la mesure des modifications |
| `SEO_JOURNAL_DEPLOIEMENTS_ENABLED` | **site** | Journal en base des mises en ligne : écrit par le site (route `deploy-notify`) ; le worker le relit sans interrupteur | Mesure | Table du journal migrée | À chaque mise en ligne |
| `GSC_HORAIRE_ENABLED` | worker | Affichages et clics Search Console heure par heure (3 jours) | Mesure | Code : `seo/p-gsc-4` ; accès Search Console | Toutes les 3 h, minute 13 |
| `SEO_GSC_IA_GENERATIVE_ENABLED` | worker | Performances dans l'IA générative de Google (28 jours : par jour, page, requête), onglet « IA et Bing » | Mesure | Code : `seo/p-gsc-2-ia-generative` ; accès Search Console | Tous les jours 07 h 42 |
| `GSC_APPARENCES_ARCHIVE_ENABLED` | les-deux | Archive des résultats enrichis par jour et par type, et son bloc à l'écran | Mesure | Code : `seo/p-mesure-2` ; `GSC_APPARENCES_ENABLED` ; accès Search Console | Tous les jours 07 h 27 |
| `GSC_APPARENCES_ALERTE_ENABLED` | worker | Alerte : baisse ou chute à zéro d'un type de résultat enrichi | Alerte | Code : `seo/p-mesure-2` ; `GSC_APPARENCES_ARCHIVE_ENABLED` ; `CONTENT_PILOTAGE_ALERTES` | Avec la tâche des alertes |
| `GSC_APPARENCES_ALERTE_FRAICHE_ENABLED` | worker | L'alerte ci-dessus lit aussi les jours récents complets (chute vue en 24-48 h) | Alerte | `GSC_APPARENCES_ALERTE_ENABLED` | Avec la tâche des alertes |
| `INSPECTION_FAMILLES_ENABLED` | worker | Échantillon « Explorée, non indexée » par famille d'URL | Mesure | Code : `seo/p-dc-7` ; accès Search Console | Tous les jours 08 h 12 |
| `SEO_AMELIORATIONS_ENABLED` | **site** | Rapports « Améliorations » lus dans les inspections déjà en base (R39) | Mesure (aucun appel à Google) | Code : `seo/o9-r-ameliorations` | À l'ouverture de l'écran |
| `SEO_404_FAMILLES_ENABLED` | **site** | Adresses « Introuvable (404) » regroupées par famille | Mesure (lecture seule) | Code : `seo/p-technique-6` ; un export déposé (`SEO_IMPORT_GSC_ENABLED`) | À l'ouverture de l'écran |
| `SEO_CONTROLES_CI` | **site** | Contrôles de la CI et Sentry lus dans la console (statuts et compteurs) | Mesure (lecture seule) | Code : `seo/r12-controles-qualite` ; `SENTRY_READ_TOKEN` et `SENTRY_ORG_SLUG` pour Sentry | À l'ouverture de l'écran |
| `KB_FACT_REDIRECTIONS_ESSAI` | **site** | Redirections d'essai de deux fiches `kb-fact` retirées | **Change le site public** (redirections) | Code : `seo/p-technique-4` | À chaque visite de la fiche retirée |
| `SEO_INSPECTION_HORS_LISTE_ENABLED` | worker | Inspection des adresses connues de Google hors du plan (V2-4 b) | Mesure | `SEO_INVENTAIRE_ENABLED` ; accès Search Console | Tous les jours 07 h 52 |
| `SEO_MOTIFS_JOUR_ENABLED` | worker | Nombre d'adresses par motif d'exclusion, chaque jour (V2-3) | Mesure | `SEO_INVENTAIRE_ENABLED` | Tous les jours 08 h 32 |
| `SEO_MOTIFS_ALERTE_ENABLED` | worker | **Alerte Telegram** : nouveau motif, forte hausse, adresse entrée en exclusion (une alerte groupée par jour au plus) | Alerte | `SEO_MOTIFS_JOUR_ENABLED` | Avec `motifs-jour` |
| `SEO_PROPOSITIONS_MOTIFS_ENABLED` | worker | Propositions de correction par motif (V2-8), à valider à l'écran | Mesure (ne publie rien) | `SEO_INVENTAIRE_ENABLED` | Le lundi 11 h 17 |
| `SEO_PLANS_DU_SITE_ENABLED` | worker | Taille de chaque plan du site et cohérence de l'index, face aux limites de Google | Mesure + alerte | Code : `seo/lot-plans-du-site` | Tous les jours 08 h 29 |
| `SEO_ENRICHIS_SERIE_ENABLED` | worker | Série quotidienne des résultats enrichis lus par l'inspection (N13) | Mesure | Code : `seo/lot-annonces-videos-enrichis` ; accès Search Console | Tous les jours 08 h 52 |
| `SEO_ECART_PLAN_ENABLED` | worker | Écart entre les pages publiques et les plans du site (P-sitemap-6) | Mesure | Aucun | Voir l'onglet « Aujourd'hui » |
| `ENTITE_SONDE_ENABLED` | worker | Mêmes faits sur l'entreprise partout : registre, JSON-LD, llms, Wikidata (P-ia-13) | Mesure | Aucun | Le 1er de chaque mois |
| `SEO_RAPPORT_MENSUEL_ENABLED` | worker | Rapport d'une page envoyé par e-mail à partir du 1er lundi du mois, après collecte du mois entier ou au plus tard le 10 (objectifs, hausses, baisses, corrections, ce qui est attendu) ; un seul envoi par mois | Courriel | `CONTENT_PILOTAGE_SEO` | Passage quotidien, envoi mensuel |
| `BING_MEDECIN_ENABLED` | worker | Médecin Bing : page du plan inconnue de Bing, exploration demandée le lendemain (10 par jour au plus) ; plan du site absent chez Bing soumis (3 par jour au plus) ; témoin : les jours de demande, une page inconnue sur cinq est mise de côté 35 jours, constats J+7/J+14/J+28 (écran « IA et Bing », 40 `GetUrlInfo` de plus par jour au plus) | Écriture chez Bing | `BING_RELEVE_ENABLED`, `BING_WMT_API_KEY` | Avec le relevé Bing quotidien |
| `HOTE_SOUS_DOMAINES_ENABLED` | worker | Liste des sous-domaines exposés (R17). NE PAS allumer avant les corrections de l'audit du 23/12 | Mesure | `HOTE_ENABLED` | Une fois par mois, avec le contrôle de l'hôte |
| `SEO_IMAGES_VIDEOS_ENABLED` | les-deux | Relevé Google des images, vidéos, Lens et Discover (P-images-1) | Mesure | Accès Search Console | Voir l'onglet « Aujourd'hui » |
| `BING_VOLUMES_ENABLED` | worker | Volumes de recherche Bing, étape du relevé Bing (F158) | Mesure | `BING_RELEVE_ENABLED` ; `BING_WMT_API_KEY` | Avec `bing-releve` |
| `JSONLD_VALIDATEUR_ENABLED` | les-deux | Validateur des données structurées servies (worker) ; offres sans lieu signalées dans la console et les journaux (site) | Mesure | Aucun | Tous les jours 08 h 22 |
| `SEO_GSC_MULTIPROPRIETE_ENABLED` | les-deux | Autorise la lecture d'une autre propriété Search Console que celle du site (P-gsc-12) | Mesure (lecture ; soumission de plan du site si un appelant la demande) | Aucun appelant actuel ; ne pas allumer avant la migration qui donne une colonne de propriété aux tables `gsc_*` | À la demande |
| `OFFRES_FIN_NOTIFIER_ENABLED` | worker | Fin d'annonce signalée à Google pour les offres d'emploi échues (N2) | **Écriture externe** (Google Indexing API) | Code : `seo/lot-annonces-videos-enrichis` ; `GOOGLE_INDEXING_API_ENABLED` (hors de cette liste) | Tous les jours 08 h 30 UTC |
| `PROSPECTS_VALEUR_ENABLED` | **site** | Onglet Prospects : par page d'arrivée (90 jours), personnes avec rendez-vous tenu, devis, Journée IA signée ; comptes seuls arrêtés au lundi, cases de 1 ou 2 masquées, aucun montant | Décision de Will (données de personnes croisées) | `PROSPECTS_ARRIVEE_ENABLED=true` (R38) ; rendez-vous rattachés à une fiche client. Se pose par `coolify-drapeau.yml`, cible `site` seulement | À l'affichage |
| `KB_FACT_FUSION_THEMES` | worker | Regroupe les fiches `kb-fact` d'un seul thème en une page et redirige les anciennes adresses (P-dc-3). Valeur : `ai-act`, ou vide pour retirer (jamais `true`) | **Change le site public** (pages archivées, redirections) | Aucun ; indépendant de `CONTENT_PILOTAGE_SEO`. Retirer la page de thème en console : le seed avertit et ne regroupe plus rien ; les fiches déjà archivées se republient à la main | À chaque seed content-gen, donc **après chaque mise en ligne** |
| `SEO_PAGES_TEMOINS_ENABLED` | worker | Pages témoins comparées à chaque mise en ligne (statut, noindex, canonique, JSON-LD, titre) ; alerte Telegram ; ne bloque rien | Alerte | Aucun | Toutes les 20 min |
| `SEO_VEILLE_GOOGLE_ENABLED` | worker | Incidents et veille mensuelle de la documentation Google (dont l'API « IA générative ») | Mesure | Code : `seo/lot-google` (veille « IA générative » : `seo/p-gsc-2-veille`) | Tous les jours (incidents) ; le 1er du mois (documentation) |
| `ACTUALITES_PART_PROPRE_ENABLED` | worker | Actualité trop proche de sa source : retenue | **Change le contenu publié** | Code : `seo/lot-sujets-tri` | À la génération |
| `CLOUDFLARE_DERIVE_ENABLED` | worker | Dérive des réglages Cloudflare | Mesure + alerte | Code : `seo/lot-cloudflare-maintenance` ; `CLOUDFLARE_LECTURE_TOKEN`, `CLOUDFLARE_DERIVE_REFERENCE` | Avec la tâche planifiée |
| `PSI_BUREAU_ENABLED` | worker | Relevé PageSpeed « bureau » des mêmes pages | Mesure | Code : `seo/lot-cloudflare-maintenance` | Avec le relevé PageSpeed |
| `SEO_CORRECTEUR_ENABLED` | worker | Garde du correcteur de code (aucun passage branché à ce jour) | Aucun effet seul | Code : `seo/lot-boucle-corrections` | Jamais à ce jour |
| `SEO_VERIFICATEUR_ENABLED` | worker | Vérification à J+7, J+14, J+28 des modifications | Mesure | Code : `seo/lot-boucle-corrections` | Avec la mesure des modifications |
| `SEO_GSC_QUOTA_ENABLED` | worker | Compteur des appels Search Analytics et des refus 429, par tâche | Mesure | Code : `seo/p-gsc-11` | À chaque appel |
| `INDEXATION_STAGNANT_ALERT_ENABLED` | worker | Alerte « indexation qui stagne » | **Écriture externe** (alerte) | Suivi de l'indexation en service | Avec la surveillance du contenu |
| `SEO_ECRAN_IMAGES_ENABLED` | site | Bloc « contrôle des images » de la console | Mesure (lecture) | Code : `seo/lot-fiches-allegement` | À l'ouverture de l'écran |
| `SEO_FICHE_EQUIPE4_ENABLED` | site | Lignes supplémentaires de la lecture mensuelle | Mesure (lecture) | Code : `seo/p-gsc-11` | À l'ouverture de l'écran |
| `SEO_VALIDER_CORRECTION_ENABLED` | site | Validation d'une correction à l'écran « Équipe SEO » | Lecture et validation humaine | Code : `seo/p-gsc-11` | À l'ouverture de l'écran |
| `SEO_REDIRECTIONS_ENABLED` | **site** | « Valider » une proposition de redirection crée une 301 entre deux articles du blog, lue par le proxy (K10) ; annulable à l'écran, 20 par jour au plus | **Change le site public** | Voir « Redirections 301 validées à l'écran » plus bas | À la validation (5 min) |
| `SEO_PLANS_DECOUPAGE_ENABLED` | site | Découpage des plans d'images | **Change le site public** (plans du site) | Code : `seo/lot-plans-villes` | À chaque génération du plan |
| `OG_ARTICLE_CARTE_ENABLED` | site | Chaque article partage sa propre carte | **Change le site public** (aperçus de partage) | Code : `seo/lot-sujets-tri` | À chaque page d'article |
| `IDENTITE_SANS_DATE_CREATION_ENABLED` | les-deux | Présentation de l'entreprise sans date de création (llms, JSON-LD) | **Change le site public** | Code : `seo/lot-sujets-tri` | À chaque page |
| `SUJETS_MOTCLE_PAR_TYPE_ENABLED` | les-deux | Choix du mot-clé selon le type de contenu ; sujets comparatifs et définitions | Change les sujets produits | Code : `seo/lot-sujets-tri` | À l'amorçage et à la génération |
| `SUJETS_MOTS_CLES_PROBLEMES_ENABLED` | les-deux | Sujets par problème (temps, coût) | Change les sujets produits | Code : `seo/lot-sujets-tri` | À l'amorçage |
| `SUJETS_VILLES_ORGANISATIONS_ENABLED` | les-deux | Modèles de sujets « ville » élargis aux organisations | Change les sujets produits | Code : `seo/lot-sujets-tri` | À la génération |
| `ROBOTS_NOINDEX_LISIBLE_ENABLED` | les-deux | Les pages `noindex` restent lisibles par robots.txt | **Change le site public** (robots.txt) | Code : `seo/lot-cloudflare-maintenance` | À chaque lecture de robots.txt |
| `SEO_CORRECTIONS_AUTO_ENABLED` | les-deux | Corrections automatiques du jour (retraits du plan, annulables) | **Change le site public** | Code : `seo/lot-boucle-corrections` | Une fois par jour |
| `SEO_PLANS_CORRECTION_AUTO_ENABLED` | les-deux | Retraits automatiques d'adresses des plans du site | **Change le site public** (plans du site) | Code : `seo/lot-plans-villes` | Avec la tâche des plans |
| `SEO_DEPLOIEMENTS_RELEVE_ENABLED` | les-deux | Relevé des mises en ligne lu par les écrans et les alertes | Mesure | `SEO_JOURNAL_DEPLOIEMENTS_ENABLED` | Avec les écrans et les alertes |
| `GSC_SITEMAP_SUBMIT_ENABLED` | les-deux | Soumission des plans du site à la Search Console | **Écriture externe** (Google) | Accès Search Console en écriture | Après publication |
| `VIDEOS_SITE_ENABLED` | les-deux | Pages vidéos publiques du site | **Change le site public** | Décision D11 : à trois vidéos publiées | À chaque visite |
| `GOOGLE_INDEXING_API_ENABLED` | les-deux | Envois à l'API d'indexation de Google (offres d'emploi) | **Écriture externe** (Google) | Accès de l'API d'indexation | À la publication et à la fin d'une offre |
| `BING_RELEVE_ELARGI_ENABLED` | worker | État de la clé Bing et liens entrants chaque jour ; réglages Bing une fois par mois ; alertes Bing (P-bing-5) | Mesure + alerte | `BING_RELEVE_ENABLED` ; `BING_WMT_API_KEY` ; `CONTENT_PILOTAGE_ALERTES` pour les alertes | Avec le relevé Bing quotidien (08 h 41) |
| `BING_QUOTA_GARDE_ENABLED` | les-deux | Arrête les soumissions à Bing à 90 % du quota du jour (P-bing-5) ; les adresses au-delà sont retenues, pas renvoyées | Retient une écriture externe | `BING_WMT_API_KEY` ; poser aussi la **variable du dépôt GitHub** de même nom (ping du déploiement). `BING_QUOTA_PLAFOND_JOUR` facultatif, à la main : seulement le plafond affiché par Bing | À chaque soumission à Bing |
| `SOURCES_TRAFIC_ENABLED` | les-deux | Visites venues des autres moteurs et des IA, en totaux par semaine (R18) | Mesure + alerte | `PLAUSIBLE_*` sur le worker ; `CONTENT_PILOTAGE_ALERTES` pour les alertes | Lundi 10 h 57 |
| `SEO_DOSSIER_BING_IA_ENABLED` | **site** | Le dossier de passage de l'équipe SEO porte le dernier dépôt « AI Performance » de Bing (`geo.bingAiPerformance`), lu par R6 | Mesure (lecture seule) | Un CSV déposé dans l'onglet « IA et Bing » (sinon « indisponible ») | À la lecture du dossier |
| `SEO_ARTICLES_VILLE_ENABLED` | site | Relevé des articles « mot-clé + ville » : compte par état, texte commun, par région (onglet Google, au clic) | Mesure (lecture seule) | Code : `seo/p-dc-5` | Au clic |
| `SEO_ENRICHIS_ARCHIVE_ENABLED` | les-deux | Archive en base des résultats enrichis lus à l'inspection (page × jour × type) et courbes dans l'onglet Google (P-mesure-3) | Mesure | Migration `gsc_inspection_enrichi` passée ; inspection allumée | À chaque inspection (07 h 00, 07 h 52) |
| `SEO_SERIES_DATEES_ENABLED` | worker | Une ligne datée par instantané (résumé chiffré) et cumul mensuel des mesures techniques (P-mesure-7, R41) | Mesure | Migration `seo_series_datees` passée | À chaque passage des tâches ; cumul le dimanche (`purge`) |
| `SEO_CONSERVATION_A_BLANC_ENABLED` | worker | Compte le détail de plus de 400 jours qui serait supprimé, sans rien effacer ; l'emporte sur la purge (R41) | Mesure | Migration `seo_series_datees` passée | Le dimanche (`purge`) |
| `SEO_CONSERVATION_PURGE_ENABLED` | worker | Supprime le détail technique de plus de 400 jours, après cumul mensuel vérifié (R41) | Suppression irréversible | Un passage à blanc relu | Le dimanche (`purge`) |

**ESCALADE (O9-r) — `SEO_AMELIORATIONS_ENABLED`** : interrupteur du **site** (bloc « Rapports Améliorations » de l'onglet Google ; lecture de la base seulement, aucun appel à Google). Il n'est PAS encore posable par `coolify-drapeau.yml` : même marche à suivre que ci-dessus, avec la garde « site ». D'ici là : poser la variable à la main dans Coolify (site). Fiche : `R39-rapports-ameliorations-search-console.md`.

**ESCALADE (O9-r) — `SEO_AMELIORATIONS_ENABLED`** : interrupteur du **site** (bloc « Rapports Améliorations » de l'onglet Google ; lecture de la base seulement, aucun appel à Google). Il n'est PAS encore posable par `coolify-drapeau.yml` : même marche à suivre que ci-dessus, avec la garde « site ». D'ici là : poser la variable à la main dans Coolify (site). Fiche : `R39-rapports-ameliorations-search-console.md`.

Les trois du haut (`CITABILITE_ENABLED`, `BING_RELEVE_ENABLED`, `MAJ_ARTICLES_OPPORTUNITES`)
et `MAJ_ARTICLES_ACTIVE` étaient déjà dans le workflow ; ils sont rappelés pour avoir la liste
complète au même endroit.

Sont lus ailleurs que dans le pilotage et ne sont **pas** traités ici : `EXTERNAL_LINKS_MONITOR_ENABLED`, `CONTENT_REFRESH_ENABLED`, `CHATBOT_ENABLED`.
`HOTE_SEO_HOTE` et `EXPLORATION_CADDY_LOG` ne sont pas des interrupteurs (une valeur, pas un vrai/faux).

**G2-6, lot 2** : les interrupteurs ajoutés en fin de tableau sont tous éteints par défaut. Une ligne dont le
code est sur une branche non fusionnée ne fait rien tant que la branche n'est pas en ligne. Ceux qui disent
« Change le site public » ou « Écriture externe » ne s'allument que sur décision de Will.
**Veille mensuelle de la documentation Google** (`SEO_VEILLE_GOOGLE_ENABLED`, worker, le 1er du mois) :
le même passage vérifie, dans le document de découverte de l'API Search Console, si Search Analytics
propose les données d'IA générative (P-gsc-2-veille). Quand oui : un ticket « à relire » et une alerte,
une seule fois. Document injoignable : « indisponible », jamais « absente ».

## Commandes

Poser (allumer), par exemple pour `HOTE_ENABLED` sur le worker :

```bash
gh workflow run coolify-drapeau.yml -f cle=HOTE_ENABLED -f valeur=true -f cible=worker -f redeploy=true
```

Retirer (éteindre) : même commande avec `-f valeur=false`. Éteint, la tâche saute au passage
suivant ; rien n'est supprimé de ce qu'elle a déjà noté.

Règles de cible, refusées par le workflow si elles ne sont pas respectées :

- les interrupteurs « worker » du tableau se posent avec `-f cible=worker` ;
- `GSC_SITEMAPS_LECTURE_ENABLED`, `SEO_IMPORT_GSC_ENABLED` et les autres interrupteurs « site »
  du tableau se posent avec `-f cible=site` ;
- `GSC_APPARENCES_ARCHIVE_ENABLED`, `JSONLD_VALIDATEUR_ENABLED` et
  `SEO_GSC_MULTIPROPRIETE_ENABLED` sont refusés hors de `les-deux` ;
- `CITABILITE_ENABLED`, `BING_RELEVE_ENABLED` et `MAJ_ARTICLES_OPPORTUNITES` sont refusés
  hors de `les-deux`.

Pour `CONTENT_PILOTAGE_SEO`, le workflow ne refuse rien : c'est une consigne, il se pose sur
`les-deux` (le worker et la console le lisent).

Pour lire l'état sans rien changer : `coolify-lire-drapeaux.yml`.

## Ordre d'allumage conseillé

Un seul à la fois, et vérifier à l'écran du pilotage (ou dans le journal du worker) qu'une
ligne « fait » apparaît avant de passer au suivant.

1. `CONTENT_PILOTAGE_SEO` (les-deux), s'il n'est pas déjà allumé. Sans lui, rien d'autre ne tourne.
2. Les mesures qui n'ont besoin d'aucune clé : `CONTROLE_IMAGES_ENABLED`, `CITABILITE_ENABLED`.
3. Les mesures Search Console : `GSC_TYPES_ENABLED`, `GSC_APPARENCES_ENABLED`, `HOTE_ENABLED`
   (propriété Search Console ; le reste du contrôle se passe de clé), puis
   `GSC_SITEMAPS_LECTURE_ENABLED` (site) **avant** `TENDANCES_INDEXATION_ENABLED`, pour voir
   les sitemaps à l'écran avant qu'on en tienne un historique.
4. Les mesures qui demandent une clé : `EXPLORATION_MAISON_ENABLED` puis
   `EXPLORATION_DOSSIERS_ENABLED` (Cloudflare), `SEO_SONDES_ENABLED`, `BING_RELEVE_ENABLED`,
   `SOURCES_SITE_ENABLED` (Plausible, Sentry), `LIENS_PILOTAGE_ENABLED` (liens entrants Bing ;
   le graphe interne se passe de clé). Une clé absente donne « indisponible », jamais un zéro :
   ce n'est pas une panne.
5. `MAJ_ARTICLES_ACTIVE` puis `MAJ_ARTICLES_OPPORTUNITES` : propositions à valider à la main.
6. **En dernier**, ceux qui envoient quelque chose dehors, un par un, après avoir vu quelques
   semaines de mesures propres : `CONTENT_PILOTAGE_ALERTES` (e-mail),
   `INDEXATION_CANONIQUE_ALERT_ENABLED` (Telegram), `CONTROLE_PUBLICATION_ENABLED` (Telegram), `SOURCES_SITE_INDEXNOW_ENABLED` (IndexNow).

## Données horaires (`GSC_HORAIRE_ENABLED`, worker) : pas encore posable par le workflow

Toutes les 3 h, Search Console heure par heure (3 derniers jours, partielles comprises), montrée
dans « Santé » avec les mises en ligne (`SEO_JOURNAL_DEPLOIEMENTS_ENABLED` pour les repères).
Éteint par défaut. Il n'est pas encore dans la liste de `coolify-drapeau.yml` (ajout à faire,
avec sa garde de cible « worker ») : d'ici là, il ne se pose qu'à la main dans Coolify.

## Cohérence du plan (`SEO_COHERENCE_PLAN_ENABLED`) : à savoir au premier allumage

- **Premier contrôle** : aucun contrôle précédent n'existe, donc toutes les incohérences sont « nouvelles ».
  Une seule alerte Telegram part à la fin, avec 5 exemples au plus (pas un déluge). Les jours suivants,
  seules les nouvelles sont signalées.
- **Contrôle incomplet** : si les passages de la nuit n'atteignent pas la fin du plan (~17 600 URL), le
  jour suivant alerte « contrôle du … incomplet » une fois et l'historique garde une ligne `incomplet`.
- **Liens internes** : 20 % du budget de chaque passage leur est réservé ; chaque passage contrôle les liens
  des pages qu'il vient de lire.
- **Liste tronquée** : au-delà de 500 écarts, l'alerte le dit ; les « nouveaux » peuvent alors osciller.

## Vérifier la valeur en production (lecture seule)

`GSC_TYPES_ENABLED` et `CONTROLE_IMAGES_ENABLED` sont lus par le **worker** seulement
(`process.env`, valeur exacte `"true"`), et n'agissent que si `CONTENT_PILOTAGE_SEO` vaut aussi `"true"`.
Pour les lire sans rien modifier :

```bash
# coolify-lire-drapeaux.yml ne liste PAS ces deux clés (seulement CONTENT_PILOTAGE_SEO) : lire sur le VPS.
ssh root@178.105.55.15 'docker exec <conteneur-worker> printenv' | grep -E '^(CONTENT_PILOTAGE_SEO|GSC_TYPES_ENABLED|CONTROLE_IMAGES_ENABLED)='
ssh root@178.105.55.15 'docker logs --since 48h <conteneur-worker> 2>&1' | grep -E 'ingestion-gsc-types|controle-images'
```

Un journal « sauté : eteinte » (ou `controle_images_eteint`) veut dire interrupteur absent ou différent de `true`.
`controle-images` couvre aussi, depuis V5-2, **tous** les plans d'images (`sitemaps/images-*.xml`,
`sitemap-images-*.xml`) : instantané `seo:images-plans`.

## Si quelque chose tourne mal

Éteindre l'interrupteur concerné (`valeur=false`, même cible). Pour tout arrêter d'un coup :
`CONTENT_PILOTAGE_SEO=false` sur `les-deux`.

## Plafonds de dépenses de l'équipe SEO (deux sources à tenir identiques)

Le workflow `seo-equipe-api.yml` applique les plafonds des **secrets GitHub**. La console (jauges,
pourcentages, feu rouge/orange) les calcule depuis les **variables du serveur** :
`SEO_EQUIPE_PLAFOND_PASSAGE_USD`, `SEO_EQUIPE_PLAFOND_JOUR_USD`, `SEO_EQUIPE_PLAFOND_SEMAINE_USD`,
`SEO_EQUIPE_PLAFOND_MENSUEL_USD`. Si les deux ne sont pas posés à l'identique, le feu de la console ment
sans signal.

Procédure (Coolify, application du site, portée RUN, par Will ou une session autorisée) : poser chaque
variable avec la **même valeur** que le secret GitHub correspondant, puis redémarrer le conteneur. Valeur
absente, nulle ou invalide : la console n'affiche ni pourcentage ni alerte. Ne jamais écrire les montants
dans le dépôt (public).

## Disjoncteur de l'équipe SEO (P-autonomie-10)

Armé par défaut, sans rien poser. Il arrête l'équipe (aucun passage, aucune dépense, pilotage comme en
`observation`) après deux modifications nuisibles en 31 jours, un retour arrière raté, une dépense au-delà
d'un plafond, ou un registre illisible. Une alerte Telegram part au déclenchement. Rien ne repart seul.

Réarmer (Will seulement) : dans Coolify, poser `SEO_EQUIPE_DISJONCTEUR_REARME_LE` à la date et l'heure UTC du
moment (ex. `2027-01-15T09:00:00Z`) sur le site **et** le worker, puis redémarrer. Date invalide ou future :
ignorée. Si la dépense est encore au-delà d'un plafond, l'arrêt revient aussitôt.

## Contrôle par gabarit après mise en ligne (hors tableau : variable GitHub)

`CONTROLE_MISE_EN_LIGNE_ENABLED` n'est **pas** une variable de Coolify : c'est une variable du dépôt GitHub
(Settings, Secrets and variables, Actions, Variables), éteinte si absente. À `true`, le job `warm` de
`deploy-coolify.yml` compte par famille de pages les codes HTTP, les noindex et l'état du cache, les compare
au déploiement précédent, et alerte la console si une part monte de plus de 2 points (un gabarit nouveau
part de 0). Le premier passage n'a rien à comparer : il n'alerte pas sur les gabarits. Un échec du
contrôle ne touche jamais la mise en ligne.

Il contrôle aussi le favicon (`/favicon.ico` et les `rel=icon` de l'accueil : 200, image, carrée, 48 px ou
plus pour au moins une, non bloquée pour Googlebot-Image) ; un défaut alerte dès le premier passage,
une seule fois tant qu'il reste le même. Une adresse d'icône qui change est seulement notée au relevé.

Sous le même interrupteur, il mesure le poids par famille de pages sur les pages déjà lues : HTML
décompressé contre 2 Mo et fin de `</head>` contre 300 Ko (information à 60 %, alerte à 80 %), compression,
`Vary: Accept-Encoding` et `Content-Type`. Une page illisible est comptée « non mesurée ». L'alerte part
quand une famille entre en alerte, pas à chaque mise en ligne. Mesure seulement.

Les 30 derniers relevés sont gardés en base (table `settings`, clé `seo_controles_mise_en_ligne`), sans
migration. La console les montre à l'onglet « Santé » (« Contrôles après mise en ligne »). L'alerte arrive sous le
titre « Site en ligne : écart au contrôle ».

## Départements sans contenu en `noindex` : éteint

`DEPARTEMENTS_VIDES_NOINDEX_ENABLED` (application du site) reste **éteint**, par décision du dirigeant du
23/12. **Son allumage demande un nouvel ordre de sa part** : aucune session ne le pose de sa propre
initiative. Avant un allumage, lire le compte des départements qui sortiraient de l'index.

## Contrôle automatique

`tests/unit/ci/pilotage-seo-drapeaux-et-variables-posables.spec.ts` vérifie que chaque
interrupteur de ce tableau est dans la liste fermée du workflow, une seule fois, avec la bonne
cible et une valeur `true`/`false` seulement.

## Quota Search Analytics (P-gsc-4)

`SEO_GSC_QUOTA_ENABLED="true"` sur le worker (éteint par défaut) : les appels Search Analytics et les refus 429 sont comptés par tâche sur 10 minutes glissantes, en mémoire du worker. Alerte Telegram technique à 80 % du plafond (`SEO_GSC_QUOTA_10MIN`, défaut 12 000, soit 1 200 requêtes par minute) ou après 3 refus 429 ; dans ce second cas les appels suivants sont reportés (état « quota », le dernier relevé est gardé). Le quota de charge de Google n'a pas de chiffre publié : seul le nombre de requêtes est mesuré.

Autres drapeaux de l'onglet « Équipe SEO », éteints par défaut (application) : `SEO_VALIDER_CORRECTION_ENABLED`, `SEO_FICHE_EQUIPE4_ENABLED`.

## Redirections 301 validées à l'écran (`SEO_REDIRECTIONS_ENABLED`, site)

Avant d'allumer : migration `seo_redirections` passée ; `SEO_PROPOSITIONS_MOTIFS_ENABLED` et
`SEO_COHERENCE_PLAN_ENABLED` allumés sur le worker (sans eux, aucune proposition) ;
`SEO_VERIFICATEUR_ENABLED` sur le worker pour la mesure à J+7, J+14 et J+28 (sinon J+21 et J+28).

```bash
gh workflow run coolify-drapeau.yml -f cle=SEO_REDIRECTIONS_ENABLED -f valeur=true -f cible=site -f redeploy=true
```

Rien n'est créé sans « Valider » d'un administrateur. À la validation, l'ancienne adresse doit répondre
404 et la page d'arrivée 200, indexable. Le proxy relit la liste toutes les 5 minutes : une annulation
prend effet en dix minutes environ (cache du navigateur compris). Une création aussi, sauf si l'ancienne
adresse est visitée entre-temps : son 404 peut rester une heure chez Cloudflare. Base en panne : plus
aucune redirection, la page répond comme avant. Une adresse annulée n'est plus redirigée depuis l'écran.

À savoir : la page d'article redirige déjà (308) tout ancien slug présent dans l'historique, et l'outil ne
propose que ces slugs-là. « Valider » répond donc presque toujours « l'ancienne adresse ne répond plus
introuvable » : c'est le comportement attendu, pas une panne.

Vérifier : `curl -sI https://axion-ia.com/<ancienne adresse>` rend `301` et la bonne `location` ;
`https://axion-ia.com/api/interne/redirections` liste les redirections appliquées.

**Fusion d'article (O8).** Le même interrupteur sert aux fusions : l'article source, encore en ligne, est
archivé (jamais supprimé, texte gardé) et son adresse redirigée vers un autre article du blog, dans la même
transaction. Même plafond (20 par jour, redirections comprises). Aucun écran ne propose encore de fusion.

- Retour arrière : « Annuler la redirection » remet l'article en ligne avec son statut, son palier
  d'indexation et ses dates d'origine. Un article remis en ligne ou modifié depuis la fusion n'est pas
  touché. L'adresse ne peut ensuite plus être redirigée depuis l'écran.
- **Avant d'éteindre `SEO_REDIRECTIONS_ENABLED`, annuler les fusions** : éteint, les anciennes adresses
  affichent « Ressource retirée ».

## Retour arrière, interrupteur par interrupteur

Sauf mention, « `false` » = la commande de la section « Commandes » avec `-f valeur=false`, même cible que
l'allumage. Une clé absente de la liste fermée de `coolify-drapeau.yml` se met à `false` à la main dans
Coolify, puis se redéploie (un « Restart » ne recharge pas les variables). Après : lire l'état avec
`coolify-lire-drapeaux.yml` (ou `printenv` sur le conteneur) et vérifier « saute » au journal.

| Interrupteur | Retour arrière |
| --- | --- |
| `BING_RELEVE_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `BING_VOLUMES_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `CITABILITE_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `CONTENT_CHAINE_SUIVI` | `false`. Plus de mesure des articles ; les lignes `contenu_resultats` restent. |
| `CONTENT_PILOTAGE_ALERTES` | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas. |
| `CONTENT_PILOTAGE_SEO` | `false` sur les deux. Arrête d'un coup la file et toutes les tâches du pilotage ; l'écran se ferme, rien n'est effacé. |
| `CONTENT_SUIVI_MOTS_CLES` | `false` sur le worker. Plus de relevé J+14 ni de détail par mot-clé ; les lignes écrites restent. |
| `CONTROLE_IMAGES_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `CONTROLE_PUBLICATION_ENABLED` | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas. |
| `EXPLORATION_DOSSIERS_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `EXPLORATION_MAISON_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `EXPLORATION_SONDEUR_ROBOTS_ENABLED` | `false`, à la main dans Coolify (worker) puis redéploiement. Les mesures écrites restent. |
| `EXPLORATION_STATS_GSC_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `GSC_APPARENCES_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `GSC_MARQUE_OFFICIELLE_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `GSC_SITEMAPS_LECTURE_ENABLED` | `false` sur le site. La console ne lit plus la liste des sitemaps ; rien à défaire. |
| `GSC_SITEMAP_SUBMIT_ENABLED` | `false`. Plus de soumission du sitemap ; celles déjà faites ne se rappellent pas. |
| `GSC_TYPES_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `HOTE_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `INDEXATION_CANONIQUE_ALERT_ENABLED` | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas. |
| `INDEXATION_STAGNANT_ALERT_ENABLED` | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas. |
| `JSONLD_VALIDATEUR_ENABLED` | `false` sur le site et le worker. Le contrôle, son alerte et son compteur s'arrêtent ; le site publié ne change pas. |
| `LIENS_PILOTAGE_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `MAJ_ARTICLES_OPPORTUNITES` | `false` sur les deux. Plus de nouvelle proposition ; celles déjà en file attendent à l'écran, rien n'est publié seul. |
| `PROSPECTS_OBJECTIFS_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `SEO_ALERTES_TELEGRAM_ENABLED` | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas. |
| `SEO_ALERTES_VALEUR_ENABLED` | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas. |
| `SEO_BATTEMENT_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `SEO_COHERENCE_PLAN_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `SEO_CORRECTEUR_ENABLED` | `false`. Aucun passage n'est branché : rien n'est ouvert, rien à défaire. |
| `SEO_CORRECTIONS_AUTO_ENABLED` | `false` sur le site ET le worker : toutes les adresses retirées reviennent au plan à la régénération suivante. Pour UNE adresse : « Écarter » sa proposition à l'écran (remise au passage quotidien). |
| `SEO_DEPLOIEMENTS_RELEVE_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `SEO_EMPREINTES_ENABLED` | `false`. Les dates de modification déjà notées restent en base et ne bougent plus. |
| `SEO_IMPORT_GSC_ENABLED` | `false` sur le site. Le dépôt d'export est fermé ; les lignes déjà importées restent. |
| `SEO_INSPECTION_HORS_LISTE_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `SEO_INVENTAIRE_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `SEO_JOURNAL_DEPLOIEMENTS_ENABLED` | `false` sur le site. Les mises en ligne ne sont plus notées en base ; les lignes écrites restent, la mise en ligne ne change pas. |
| `SEO_MOTIFS_ALERTE_ENABLED` | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas. |
| `SEO_MOTIFS_JOUR_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `SEO_PROPOSITIONS_MOTIFS_ENABLED` | `false`. Plus de nouvelle proposition ; les lignes ouvertes restent à valider ou à écarter à la main. |
| `SEO_ROBOTS_DIFF_ENABLED` | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas. |
| `SEO_SONDES_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `SEO_VERIFICATEUR_ENABLED` | `false` sur le worker. Les nouvelles lignes reviennent à J+21 / J+28 ; une ligne déjà commencée à J+7 finit son calendrier. |
| `SOURCES_SITE_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `SOURCES_SITE_INDEXNOW_ENABLED` | `false`. Plus aucun signalement ; les adresses déjà envoyées à IndexNow ne se rappellent pas. |
| `TENDANCES_INDEXATION_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site. |
| `EXPLORATION_HORAIRE_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_MESURE_PR_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `GSC_HORAIRE_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `GSC_APPARENCES_ARCHIVE_ENABLED` | `false` sur les deux. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `GSC_APPARENCES_ALERTE_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `INSPECTION_FAMILLES_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_AMELIORATIONS_ENABLED` | `false` sur le site. L'effet cesse après le redéploiement ; aucune donnée n'est effacée. |
| `SEO_404_FAMILLES_ENABLED` | `false` sur le site. L'effet cesse après le redéploiement ; aucune donnée n'est effacée. |
| `SEO_CONTROLES_CI` | `false` sur le site. L'effet cesse après le redéploiement ; aucune donnée n'est effacée. |
| `KB_FACT_REDIRECTIONS_ESSAI` | `false` sur le site. L'effet cesse après le redéploiement ; aucune donnée n'est effacée. |
| `SEO_PLANS_DU_SITE_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_ENRICHIS_SERIE_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_ECART_PLAN_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `ENTITE_SONDE_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `HOTE_SOUS_DOMAINES_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_IMAGES_VIDEOS_ENABLED` | `false` sur les deux. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `OFFRES_FIN_NOTIFIER_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_GSC_MULTIPROPRIETE_ENABLED` | `false` sur les deux. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `PROSPECTS_VALEUR_ENABLED` | `false` sur le site. L'effet cesse après le redéploiement ; aucune donnée n'est effacée. |
| `SEO_GSC_QUOTA_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_VEILLE_GOOGLE_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `CLOUDFLARE_DERIVE_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `PSI_BUREAU_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `BING_RELEVE_ELARGI_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `ACTUALITES_PART_PROPRE_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_VALIDER_CORRECTION_ENABLED` | `false` sur le site. L'effet cesse après le redéploiement ; aucune donnée n'est effacée. |
| `SEO_REDIRECTIONS_ENABLED` | `false` sur le site : plus aucune 301 appliquée après le redéploiement ; les lignes restent. Pour UNE adresse : « Annuler la redirection » à l'écran. |
| `SEO_FICHE_EQUIPE4_ENABLED` | `false` sur le site. L'effet cesse après le redéploiement ; aucune donnée n'est effacée. |
| `SEO_PLANS_DECOUPAGE_ENABLED` | `false` sur le site. L'effet cesse après le redéploiement ; aucune donnée n'est effacée. |
| `OG_ARTICLE_CARTE_ENABLED` | `false` sur le site. L'effet cesse après le redéploiement ; aucune donnée n'est effacée. |
| `SOURCES_TRAFIC_ENABLED` | `false` sur les deux. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `GOOGLE_INDEXING_API_ENABLED` | `false` sur les deux. Plus aucun envoi ; ce qui est déjà parti ne se rappelle pas. |
| `SEO_PLANS_CORRECTION_AUTO_ENABLED` | `false` sur les deux. Plus aucun retrait, et les adresses retirées reviennent au plan. |
| `ROBOTS_NOINDEX_LISIBLE_ENABLED` | `false` sur les deux. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `BING_QUOTA_GARDE_ENABLED` | `false` sur les deux, ET la variable du dépôt GitHub de même nom (ping après mise en ligne). Les envois ne sont plus retenus par le quota. |
| `SUJETS_MOTCLE_PAR_TYPE_ENABLED` | `false` sur les deux. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SUJETS_MOTS_CLES_PROBLEMES_ENABLED` | `false` sur les deux. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SUJETS_VILLES_ORGANISATIONS_ENABLED` | `false` sur les deux. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `KB_FACT_FUSION_THEMES` | Vider la variable sur le worker D'ABORD, puis republier à la main les fiches archivées. |
| `GSC_APPARENCES_ALERTE_FRAICHE_ENABLED` | `false`. L'alerte ne lit plus que les jours définitifs ; les alertes déjà envoyées ne se rappellent pas. |
| `SEO_PAGES_TEMOINS_ENABLED` | `false`. La tâche saute au passage suivant ; les relevés restent dans les réglages, sans effet sur le site. |
| `SEO_ECRAN_IMAGES_ENABLED` | `false`. Le bloc disparaît de la console ; rien n'est écrit ni effacé. |
| `IDENTITE_SANS_DATE_CREATION_ENABLED` | `false` sur les deux. Les pages reprennent l'ancienne présentation une fois les caches rafraîchis ; ce que les moteurs ont déjà lu ne se rappelle pas. |
| `VIDEOS_SITE_ENABLED` | `false` sur les deux. Les pages vidéos publiques se ferment ; une page déjà indexée le reste jusqu'au passage des moteurs. |
| `SEO_DOSSIER_BING_IA_ENABLED` | `false`. Le dossier de passage ne porte plus le dépôt « AI Performance » ; le dépôt reste en base. |
| `SEO_ARTICLES_VILLE_ENABLED` | `false`. Le bloc disparaît de la console ; lecture seule, rien à défaire. |
| `SEO_ENRICHIS_ARCHIVE_ENABLED` | `false` sur les deux. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_GSC_IA_GENERATIVE_ENABLED` | `false` sur le worker. La tâche saute au passage suivant ; le dernier relevé reste dans les réglages, sans effet sur le site. |
| `SEO_RAPPORT_MENSUEL_ENABLED` | `false` sur le worker. Plus aucun envoi ; les e-mails déjà partis ne se rappellent pas. |
| `BING_MEDECIN_ENABLED` | `false` sur le worker. Plus aucune demande à Bing ni constat ; les demandes déjà envoyées ne se rappellent pas. |
| `SEO_SERIES_DATEES_ENABLED` | `false` sur le worker. L'effet cesse après le redéploiement ; ce qui est déjà écrit reste. |
| `SEO_CONSERVATION_A_BLANC_ENABLED` | `false` sur le worker. Ce mode n'écrit ni n'efface rien. |
| `SEO_CONSERVATION_PURGE_ENABLED` | `false` sur le worker. Plus aucune suppression ; le détail déjà supprimé ne revient pas, ses cumuls mensuels restent. |

### Interrupteurs neufs, pas encore posables par le workflow

Éteints par défaut, à poser à la main dans Coolify tant que le workflow ne les liste pas :
`SEO_VERIFICATEUR_ENABLED` (worker), `SEO_CORRECTIONS_AUTO_ENABLED` (site ET worker),
`CONTENT_SUIVI_MOTS_CLES` (worker, avec `CONTENT_CHAINE_SUIVI`). `SEO_CORRECTEUR_ENABLED` n'a aucun
appelant : ne pas le poser.

K10-auto ne retire qu'en mode `auto_borne`, disjoncteur fermé, après deux contrôles du plan terminés à
deux jours différents. Au rallumage, un retrait non reconfirmé depuis 3 jours est ignoré jusqu'au
passage suivant du worker.
