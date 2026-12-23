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

| Interrupteur                         | Où (cible) | Ce que ça allume                                                                                                                                                                                                                                                                    | Type                                                                   | Prérequis (en plus de `CONTENT_PILOTAGE_SEO`)                                                                                                                                  | Quand ça tourne (Paris)                               |
| ------------------------------------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `CONTENT_PILOTAGE_SEO`               | les-deux   | La file `seo-pilotage` du worker et l'écran de la console                                                                                                                                                                                                                           | Mesure                                                                 | Base à jour (migrations du pilotage)                                                                                                                                           | Selon chaque tâche                                    |
| `CITABILITE_ENABLED`                 | les-deux   | Note de citabilité de chaque page indexable                                                                                                                                                                                                                                         | Mesure                                                                 | Aucun                                                                                                                                                                          | Lundi 11 h 37                                         |
| `BING_RELEVE_ENABLED`                | les-deux   | Relevé Bing (impressions, clics, position par page)                                                                                                                                                                                                                                 | Mesure                                                                 | `BING_WMT_API_KEY` sur le worker                                                                                                                                               | Lundi 08 h 37                                         |
| `MAJ_ARTICLES_OPPORTUNITES`          | les-deux   | Propositions de mise à jour d'articles, à valider à l'écran                                                                                                                                                                                                                         | Mesure (ne publie rien)                                                | `MAJ_ARTICLES_ACTIVE=true` aussi                                                                                                                                               | Lundi 10 h 47                                         |
| `GSC_TYPES_ENABLED`                  | worker     | Import Search Console des types image, vidéo, Discover, Actualités                                                                                                                                                                                                                  | Mesure                                                                 | Accès Search Console (`GSC_OAUTH_*`, `GSC_PROPERTY_URL`)                                                                                                                       | Tous les jours 07 h 17                                |
| `GSC_APPARENCES_ENABLED`             | worker     | Relevé des « apparences dans les résultats » (90 jours)                                                                                                                                                                                                                             | Mesure                                                                 | Accès Search Console                                                                                                                                                           | Mardi 07 h 27                                         |
| `GSC_MARQUE_OFFICIELLE_ENABLED`      | worker     | Étalonne la part « marque » sur le classement officiel de la Search Console (28 jours) et mesure l'écart avec l'heuristique ; sans volume suffisant : « indisponible pour la propriété »                                                                                            | Mesure                                                                 | Accès Search Console                                                                                                                                                           | Mercredi 07 h 37                                      |
| `HOTE_ENABLED`                       | worker     | Contrôle de l'hôte : robots.txt servi, DNS, TLS, redirections, propriété Search Console                                                                                                                                                                                             | Mesure (lecture seule)                                                 | Accès Search Console pour la propriété                                                                                                                                         | Tous les jours 07 h 27                                |
| `EXPLORATION_MAISON_ENABLED`         | worker     | Statistiques d'exploration par les robots (robot × code HTTP, 3 jours)                                                                                                                                                                                                              | Mesure                                                                 | `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ZONE_ID`                                                                                                                                 | Tous les jours 07 h 37                                |
| `EXPLORATION_DOSSIERS_ENABLED`       | worker     | Exploration par dossier du site ; **propose** des retouches de robots.txt, ne le modifie jamais                                                                                                                                                                                     | Mesure                                                                 | `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ZONE_ID`                                                                                                                                 | Lundi 07 h 57                                         |
| `EXPLORATION_STATS_GSC_ENABLED`      | worker     | H12 : lit l'export CSV « Statistiques d'exploration » de la Search Console ; alerte si les demandes baissent de plus de 30 % (7 j contre 7 j)                                                                                                                                       | Mesure + alerte                                                        | `EXPLORATION_GSC_CSV` (chemin du CSV déposé à la main sur le worker) ; l'alerte part si `CONTENT_PILOTAGE_ALERTES` est allumé                                                  | Lundi 08 h 07                                         |
| `TENDANCES_INDEXATION_ENABLED`       | worker     | Historique des sitemaps et des motifs d'exclusion ; alerte si un motif grossit de plus de 20 %                                                                                                                                                                                      | Mesure                                                                 | Accès Search Console ; pages inspectées déjà en base                                                                                                                           | Lundi 08 h 17                                         |
| `SEO_ALERTES_TELEGRAM_ENABLED`       | worker     | Alertes GRAVES du pilotage SEO (robots.txt changé, …) : un message de plus dans le groupe Telegram « système », en plus du courriel ; ÉTEINT par défaut                                                                                                                             | Alerte                                                                 | `CONTENT_PILOTAGE_ALERTES` allumé (sinon aucune alerte n'est détectée)                                                                                                         | Avec la tâche des alertes                             |
| `SEO_ROBOTS_DIFF_ENABLED`            | worker     | Détecteur robots.txt (O1-r) : compare le fichier servi à celui de la veille et vérifie qu'aucune adresse du plan n'est interdite à Googlebot ; alerte GRAVE ; lecture seule                                                                                                         | Alerte                                                                 | `CONTENT_PILOTAGE_ALERTES` allumé ; `SEO_ALERTES_TELEGRAM_ENABLED` pour Telegram                                                                                               | Avec la tâche des alertes                             |
| `SEO_ALERTES_VALEUR_ENABLED`         | worker     | Alertes de VALEUR du pilotage SEO (motif d'exclusion +20 % et +50 adresses, 404 en hausse de 30 %, gabarit −30 % des clics) avec l'intervalle de SHA ; alimente le feu « Valeurs » de l'onglet Santé ; ÉTEINT par défaut                                                            | Alerte                                                                 | `CONTENT_PILOTAGE_ALERTES` allumé                                                                                                                                              | Avec la tâche des alertes                             |
| `SEO_SONDES_ENABLED`                 | worker     | Sondes hors API : Web Vitals (CrUX), Safe Browsing, HTTPS, vidéo                                                                                                                                                                                                                    | Mesure                                                                 | Clés `CRUX_API_KEY`, `SAFE_BROWSING_API_KEY` (absente = « indisponible »)                                                                                                      | Mardi 09 h 07                                         |
| `SOURCES_SITE_ENABLED`               | worker     | Visites par page (Plausible) et erreurs par chemin public (Sentry)                                                                                                                                                                                                                  | Mesure                                                                 | `PLAUSIBLE_*` et `SENTRY_*` (absente = « indisponible »)                                                                                                                       | Tous les jours 09 h 57                                |
| `CONTROLE_IMAGES_ENABLED`            | worker     | Contrôle des images des pages ; n'écrit aucune métadonnée                                                                                                                                                                                                                           | Mesure                                                                 | Aucun                                                                                                                                                                          | Lundi 12 h 07                                         |
| `LIENS_PILOTAGE_ENABLED`             | worker     | Liens internes (pages orphelines, profondeur), liens entrants Bing, CSV Search Console déposé                                                                                                                                                                                       | Mesure                                                                 | `BING_WMT_API_KEY` pour les liens entrants                                                                                                                                     | 1er du mois 11 h 37                                   |
| `GSC_SITEMAPS_LECTURE_ENABLED`       | **site**   | La console lit la liste des sitemaps déclarés dans Search Console                                                                                                                                                                                                                   | Mesure (appel à Google en lecture)                                     | Accès Search Console sur le **site**                                                                                                                                           | À l'ouverture de l'écran                              |
| `SEO_IMPORT_GSC_ENABLED`             | **site**   | Dépôt d'un export « Pages » de la Search Console (zip ou csv) dans l'onglet Google : motifs d'exclusion par jour et adresses de l'inventaire (V2-5) ; aucun appel à Google                                                                                                          | Mesure (dépôt humain)                                                  | Migration M1 passée (table absente : « indisponible »)                                                                                                                         | À chaque dépôt (geste humain)                         |
| `CONTENT_PILOTAGE_ALERTES`           | worker     | **E-mail** groupé des problèmes sérieux, au destinataire du rapport hebdomadaire                                                                                                                                                                                                    | **Écriture externe** (e-mail)                                          | Messagerie en service ; Redis                                                                                                                                                  | Toutes les 6 h                                        |
| `INDEXATION_CANONIQUE_ALERT_ENABLED` | worker     | **Alerte Telegram** « canonique divergente » après l'inspection d'URL                                                                                                                                                                                                               | **Écriture externe** (Telegram)                                        | Inspection d'URL en service ; bot Telegram                                                                                                                                     | À chaque inspection                                   |
| `CONTROLE_PUBLICATION_ENABLED`       | worker     | V5-1 : ~60 s après CHAQUE publication (article, actualité, connaissance, Q&R, fiche équipe, vidéo, épingle, image de la banque), contrôle de la page : 200, robots, canonique, JSON-LD, présence dans le bon plan ; **alerte Telegram** au premier écart (une par page et par 24 h) | **Écriture externe** (Telegram)                                        | Bot Telegram ; journal `seo:controle-publication`                                                                                                                              | ~60 s après la publication                            |
| `SOURCES_SITE_INDEXNOW_ENABLED`      | worker     | **Signale à IndexNow** les pages modifiées par le pilotage (curseur, borné)                                                                                                                                                                                                         | **Écriture externe** (IndexNow)                                        | `SOURCES_SITE_ENABLED=true` ; `INDEXNOW_KEY`                                                                                                                                   | Avec `sources-site`                                   |
| `SEO_COHERENCE_PLAN_ENABLED`         | worker     | Contrôle quotidien de 100 % des URL du plan (200, noindex, canonique, redirection, robots.txt) + liens internes cassés ; alerte Telegram « nouvelle incohérence » ; état `seo:coherence-plan`                                                                                       | Mesure (lecture du site public, débit borné : 2 requêtes en parallèle) | Aucun                                                                                                                                                                          | Tous les jours 02 h 12 à 06 h 12 (reprise au curseur) |
| `SEO_BATTEMENT_ENABLED`              | worker     | Battement de cœur : écrit un passage par tâche (hash Redis `seo:passages`) et alerte Telegram « tâche allumée sans passage depuis 2 cadences »                                                                                                                                      | Mesure (aucune écriture en base)                                       | Aucun                                                                                                                                                                          | Toutes les heures (minute 23)                         |
| `SEO_EMPREINTES_ENABLED`             | worker     | Dates de modification RÉELLES (V2-6) : empreinte du texte principal de chaque page lue par le contrôle du plan ; la date ne change qu'après deux relevés identiques ; garde « changement de gabarit »                                                                               | Mesure (aucune requête de plus, écrit `seo_pages_empreintes`)          | `SEO_COHERENCE_PLAN_ENABLED=true` (la tâche vit dans ce contrôle) ; migration M1 passée (table absente : sautée)                                                               | Avec `coherence-plan` (02 h 12 à 06 h 12)             |
| `SEO_INVENTAIRE_ENABLED`             | worker     | Inventaire des adresses connues de Google (V2-4) : une ligne par adresse (plan, routes, Search Analytics sur 16 mois), avec ce qu'on en attend ; aucune suppression                                                                                                                 | Mesure (aucun appel à Google)                                          | `CONTENT_PILOTAGE_SEO` ; migration M1 passée (table absente : la tâche saute)                                                                                                  | Tous les jours 06 h 52                                |
| `PROSPECTS_OBJECTIFS_ENABLED`        | worker     | G1 : conversions par page d'arrivée × objectif (2 requêtes Plausible de plus par passage de `sources-site`) ; carte « Prospects » de l'onglet Prospects                                                                                                                             | Mesure                                                                 | `SOURCES_SITE_ENABLED=true` ; `PLAUSIBLE_*` ; liste `PLAUSIBLE_GOALS` (noms d'objectifs séparés par des virgules). Se pose par `coolify-drapeau.yml`, cible `worker` seulement | Avec `sources-site`                                   |

**ESCALADE (H8) — `EXPLORATION_SONDEUR_ROBOTS_ENABLED`** : interrupteur du sondeur des robots (worker, tâche quotidienne 07 h 47, mesure + alerte ; journal Caddy `EXPLORATION_CADDY_LOG` facultatif). Il n'est PAS encore posable par `coolify-drapeau.yml` (workflow : hors périmètre de la PR H8). À faire par Will ou une session autorisée : ajouter la clé à la liste fermée et à la garde « worker » du workflow, PUIS remettre la ligne dans le tableau ci-dessus (le test `pilotage-seo-drapeaux-r37-complet` l'exige). D'ici là : poser la variable à la main dans Coolify (worker).

**ESCALADE (O9-r) — `SEO_AMELIORATIONS_ENABLED`** : interrupteur du **site** (bloc « Rapports Améliorations » de l'onglet Google ; lecture de la base seulement, aucun appel à Google). Il n'est PAS encore posable par `coolify-drapeau.yml` : même marche à suivre que ci-dessus, avec la garde « site ». D'ici là : poser la variable à la main dans Coolify (site). Fiche : `R39-rapports-ameliorations-search-console.md`.

Les trois du haut (`CITABILITE_ENABLED`, `BING_RELEVE_ENABLED`, `MAJ_ARTICLES_OPPORTUNITES`)
et `MAJ_ARTICLES_ACTIVE` étaient déjà dans le workflow ; ils sont rappelés pour avoir la liste
complète au même endroit.

Sont lus ailleurs que dans le pilotage et ne sont **pas** traités ici : `GSC_HCU_MONITOR_ENABLED`,
`EXTERNAL_LINKS_MONITOR_ENABLED`, `CONTENT_REFRESH_ENABLED`, `CHATBOT_ENABLED`.
`HOTE_SEO_HOTE` et `EXPLORATION_CADDY_LOG` ne sont pas des interrupteurs (une valeur, pas un vrai/faux).

## Commandes

Poser (allumer), par exemple pour `HOTE_ENABLED` sur le worker :

```bash
gh workflow run coolify-drapeau.yml -f cle=HOTE_ENABLED -f valeur=true -f cible=worker -f redeploy=true
```

Retirer (éteindre) : même commande avec `-f valeur=false`. Éteint, la tâche saute au passage
suivant ; rien n'est supprimé de ce qu'elle a déjà noté.

Règles de cible, refusées par le workflow si elles ne sont pas respectées :

- les interrupteurs « worker » du tableau se posent avec `-f cible=worker` ;
- `GSC_SITEMAPS_LECTURE_ENABLED` se pose avec `-f cible=site` ;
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

## Contrôle automatique

`tests/unit/ci/pilotage-seo-drapeaux-et-variables-posables.spec.ts` vérifie que chaque
interrupteur de ce tableau est dans la liste fermée du workflow, une seule fois, avec la bonne
cible et une valeur `true`/`false` seulement.

## Retour arrière, interrupteur par interrupteur

Sauf mention, « `false` » = la commande de la section « Commandes » avec `-f valeur=false`, même cible que
l'allumage. Une clé absente de la liste fermée de `coolify-drapeau.yml` se met à `false` à la main dans
Coolify, puis se redéploie (un « Restart » ne recharge pas les variables). Après : lire l'état avec
`coolify-lire-drapeaux.yml` (ou `printenv` sur le conteneur) et vérifier « saute » au journal.

| Interrupteur                         | Retour arrière                                                                                                                                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BING_RELEVE_ENABLED`                | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `BING_VOLUMES_ENABLED`               | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `CITABILITE_ENABLED`                 | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `CONTENT_CHAINE_SUIVI`               | `false`. Plus de mesure des articles ; les lignes `contenu_resultats` restent.                                                                                                                        |
| `CONTENT_PILOTAGE_ALERTES`           | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas.                                                                                                                         |
| `CONTENT_PILOTAGE_SEO`               | `false` sur les deux. Arrête d'un coup la file et toutes les tâches du pilotage ; l'écran se ferme, rien n'est effacé.                                                                                |
| `CONTENT_SUIVI_MOTS_CLES`            | `false` sur le worker. Plus de relevé J+14 ni de détail par mot-clé ; les lignes écrites restent.                                                                                                     |
| `CONTROLE_IMAGES_ENABLED`            | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `CONTROLE_PUBLICATION_ENABLED`       | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas.                                                                                                                         |
| `EXPLORATION_DOSSIERS_ENABLED`       | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `EXPLORATION_MAISON_ENABLED`         | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `EXPLORATION_SONDEUR_ROBOTS_ENABLED` | `false`, à la main dans Coolify (worker) puis redéploiement. Les mesures écrites restent.                                                                                                             |
| `EXPLORATION_STATS_GSC_ENABLED`      | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `GSC_APPARENCES_ENABLED`             | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `GSC_HCU_MONITOR_ENABLED`            | Retirer la variable du worker puis redéployer : la surveillance n'est plus démarrée.                                                                                                                  |
| `GSC_MARQUE_OFFICIELLE_ENABLED`      | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `GSC_SITEMAPS_LECTURE_ENABLED`       | `false` sur le site. La console ne lit plus la liste des sitemaps ; rien à défaire.                                                                                                                   |
| `GSC_SITEMAP_SUBMIT_ENABLED`         | `false`. Plus de soumission du sitemap ; celles déjà faites ne se rappellent pas.                                                                                                                     |
| `GSC_TYPES_ENABLED`                  | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `HOTE_ENABLED`                       | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `INDEXATION_CANONIQUE_ALERT_ENABLED` | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas.                                                                                                                         |
| `INDEXATION_STAGNANT_ALERT_ENABLED`  | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas.                                                                                                                         |
| `JSONLD_VALIDATEUR_ENABLED`          | `false` sur le site et le worker. Le contrôle, son alerte et son compteur s'arrêtent ; le site publié ne change pas.                                                                                  |
| `LIENS_PILOTAGE_ENABLED`             | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `MAJ_ARTICLES_OPPORTUNITES`          | `false` sur les deux. Plus de nouvelle proposition ; celles déjà en file attendent à l'écran, rien n'est publié seul.                                                                                 |
| `PROSPECTS_OBJECTIFS_ENABLED`        | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SEO_ALERTES_TELEGRAM_ENABLED`       | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas.                                                                                                                         |
| `SEO_ALERTES_VALEUR_ENABLED`         | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas.                                                                                                                         |
| `SEO_BATTEMENT_ENABLED`              | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SEO_COHERENCE_PLAN_ENABLED`         | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SEO_CORRECTEUR_ENABLED`             | `false`. Aucun passage n'est branché : rien n'est ouvert, rien à défaire.                                                                                                                             |
| `SEO_CORRECTIONS_AUTO_ENABLED`       | `false` sur le site ET le worker : toutes les adresses retirées reviennent au plan à la régénération suivante. Pour UNE adresse : « Écarter » sa proposition à l'écran (remise au passage quotidien). |
| `SEO_DEPLOIEMENTS_RELEVE_ENABLED`    | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SEO_EMPREINTES_ENABLED`             | `false`. Les dates de modification déjà notées restent en base et ne bougent plus.                                                                                                                    |
| `SEO_IMPORT_GSC_ENABLED`             | `false` sur le site. Le dépôt d'export est fermé ; les lignes déjà importées restent.                                                                                                                 |
| `SEO_INSPECTION_HORS_LISTE_ENABLED`  | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SEO_INVENTAIRE_ENABLED`             | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SEO_JOURNAL_DEPLOIEMENTS_ENABLED`   | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SEO_MOTIFS_ALERTE_ENABLED`          | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas.                                                                                                                         |
| `SEO_MOTIFS_JOUR_ENABLED`            | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SEO_PROPOSITIONS_MOTIFS_ENABLED`    | `false`. Plus de nouvelle proposition ; les lignes ouvertes restent à valider ou à écarter à la main.                                                                                                 |
| `SEO_ROBOTS_DIFF_ENABLED`            | `false`. Plus aucun envoi ensuite ; ce qui est déjà parti ne se rappelle pas.                                                                                                                         |
| `SEO_SONDES_ENABLED`                 | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SEO_VERIFICATEUR_ENABLED`           | `false` sur le worker. Les nouvelles lignes reviennent à J+21 / J+28 ; une ligne déjà commencée à J+7 finit son calendrier.                                                                           |
| `SOURCES_SITE_ENABLED`               | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |
| `SOURCES_SITE_INDEXNOW_ENABLED`      | `false`. Plus aucun signalement ; les adresses déjà envoyées à IndexNow ne se rappellent pas.                                                                                                         |
| `TENDANCES_INDEXATION_ENABLED`       | `false`. La tâche saute au passage suivant ; les relevés déjà écrits restent en base, sans effet sur le site.                                                                                         |

### Interrupteurs neufs, pas encore posables par le workflow

Éteints par défaut, à poser à la main dans Coolify tant que le workflow ne les liste pas :
`SEO_VERIFICATEUR_ENABLED` (worker), `SEO_CORRECTIONS_AUTO_ENABLED` (site ET worker),
`CONTENT_SUIVI_MOTS_CLES` (worker, avec `CONTENT_CHAINE_SUIVI`). `SEO_CORRECTEUR_ENABLED` n'a aucun
appelant : ne pas le poser.
