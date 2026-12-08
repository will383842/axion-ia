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

| Interrupteur                         | Où (cible) | Ce que ça allume                                                                                                                                                                                                                                                                                                                                                                                                   | Type                                                                   | Prérequis (en plus de `CONTENT_PILOTAGE_SEO`)                                                                                      | Quand ça tourne (Paris)                               |
| ------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `CONTENT_PILOTAGE_SEO`               | les-deux   | La file `seo-pilotage` du worker et l'écran de la console                                                                                                                                                                                                                                                                                                                                                          | Mesure                                                                 | Base à jour (migrations du pilotage)                                                                                               | Selon chaque tâche                                    |
| `CITABILITE_ENABLED`                 | les-deux   | Note de citabilité de chaque page indexable                                                                                                                                                                                                                                                                                                                                                                        | Mesure                                                                 | Aucun                                                                                                                              | Lundi 11 h 37                                         |
| `BING_RELEVE_ENABLED`                | les-deux   | Relevé Bing (impressions, clics, position par page)                                                                                                                                                                                                                                                                                                                                                                | Mesure                                                                 | `BING_WMT_API_KEY` sur le worker                                                                                                   | Lundi 08 h 37                                         |
| `MAJ_ARTICLES_OPPORTUNITES`          | les-deux   | Propositions de mise à jour d'articles, à valider à l'écran                                                                                                                                                                                                                                                                                                                                                        | Mesure (ne publie rien)                                                | `MAJ_ARTICLES_ACTIVE=true` aussi                                                                                                   | Lundi 10 h 47                                         |
| `GSC_TYPES_ENABLED`                  | worker     | Import Search Console des types image, vidéo, Discover, Actualités                                                                                                                                                                                                                                                                                                                                                 | Mesure                                                                 | Accès Search Console (`GSC_OAUTH_*`, `GSC_PROPERTY_URL`)                                                                           | Tous les jours 07 h 17                                |
| `GSC_APPARENCES_ENABLED`             | worker     | Relevé des « apparences dans les résultats » (90 jours)                                                                                                                                                                                                                                                                                                                                                            | Mesure                                                                 | Accès Search Console                                                                                                               | Mardi 07 h 27                                         |
| `HOTE_ENABLED`                       | worker     | Contrôle de l'hôte : robots.txt servi, DNS, TLS, redirections, propriété Search Console                                                                                                                                                                                                                                                                                                                            | Mesure (lecture seule)                                                 | Accès Search Console pour la propriété                                                                                             | Tous les jours 07 h 27                                |
| `EXPLORATION_MAISON_ENABLED`         | worker     | Statistiques d'exploration par les robots (robot × code HTTP, 3 jours)                                                                                                                                                                                                                                                                                                                                             | Mesure                                                                 | `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ZONE_ID`                                                                                     | Tous les jours 07 h 37                                |
| `EXPLORATION_DOSSIERS_ENABLED`       | worker     | Exploration par dossier du site ; **propose** des retouches de robots.txt, ne le modifie jamais                                                                                                                                                                                                                                                                                                                    | Mesure                                                                 | `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ZONE_ID`                                                                                     | Lundi 07 h 57                                         |
| `EXPLORATION_STATS_GSC_ENABLED`      | worker     | H12 : lit l'export CSV « Statistiques d'exploration » de la Search Console ; alerte si les demandes baissent de plus de 30 % (7 j contre 7 j)                                                                                                                                                                                                                                                                      | Mesure + alerte                                                        | `EXPLORATION_GSC_CSV` (chemin du CSV déposé à la main sur le worker) ; l'alerte part si `CONTENT_PILOTAGE_ALERTES` est allumé      | Lundi 08 h 07                                         |
| `EXPLORATION_SONDEUR_ROBOTS_ENABLED` | worker     | H8 : sondeur des robots. Journal Caddy (`EXPLORATION_CADDY_LOG`) : Googlebot et Bingbot vérifiés par DNS inverse, robots d'IA déclarés ; requêtes par type (page, `?_rsc=`, Markdown…), refus 403/429, 5xx, durée p75 ; TTFB p75 de 30 pages ; empreinte de robots.txt. Alertes : part de pages < 50 %, refus/5xx à un moteur vérifié, TTFB p75 > 500 ms, robots.txt modifié. Aucune adresse IP ni chemin conservé | Mesure + alerte                                                        | `EXPLORATION_CADDY_LOG` (facultatif : sans lui, seuls TTFB et robots.txt) ; l'alerte part si `CONTENT_PILOTAGE_ALERTES` est allumé | Tous les jours 07 h 47                                |
| `TENDANCES_INDEXATION_ENABLED`       | worker     | Historique des sitemaps et des motifs d'exclusion ; alerte si un motif grossit de plus de 20 %                                                                                                                                                                                                                                                                                                                     | Mesure                                                                 | Accès Search Console ; pages inspectées déjà en base                                                                               | Lundi 08 h 17                                         |
| `SEO_SONDES_ENABLED`                 | worker     | Sondes hors API : Web Vitals (CrUX), Safe Browsing, HTTPS, vidéo                                                                                                                                                                                                                                                                                                                                                   | Mesure                                                                 | Clés `CRUX_API_KEY`, `SAFE_BROWSING_API_KEY` (absente = « indisponible »)                                                          | Mardi 09 h 07                                         |
| `SOURCES_SITE_ENABLED`               | worker     | Visites par page (Plausible) et erreurs par chemin public (Sentry)                                                                                                                                                                                                                                                                                                                                                 | Mesure                                                                 | `PLAUSIBLE_*` et `SENTRY_*` (absente = « indisponible »)                                                                           | Tous les jours 09 h 57                                |
| `CONTROLE_IMAGES_ENABLED`            | worker     | Contrôle des images des pages ; n'écrit aucune métadonnée                                                                                                                                                                                                                                                                                                                                                          | Mesure                                                                 | Aucun                                                                                                                              | Lundi 12 h 07                                         |
| `LIENS_PILOTAGE_ENABLED`             | worker     | Liens internes (pages orphelines, profondeur), liens entrants Bing, CSV Search Console déposé                                                                                                                                                                                                                                                                                                                      | Mesure                                                                 | `BING_WMT_API_KEY` pour les liens entrants                                                                                         | 1er du mois 11 h 37                                   |
| `GSC_SITEMAPS_LECTURE_ENABLED`       | **site**   | La console lit la liste des sitemaps déclarés dans Search Console                                                                                                                                                                                                                                                                                                                                                  | Mesure (appel à Google en lecture)                                     | Accès Search Console sur le **site**                                                                                               | À l'ouverture de l'écran                              |
| `CONTENT_PILOTAGE_ALERTES`           | worker     | **E-mail** groupé des problèmes sérieux, au destinataire du rapport hebdomadaire                                                                                                                                                                                                                                                                                                                                   | **Écriture externe** (e-mail)                                          | Messagerie en service ; Redis                                                                                                      | Toutes les 6 h                                        |
| `INDEXATION_CANONIQUE_ALERT_ENABLED` | worker     | **Alerte Telegram** « canonique divergente » après l'inspection d'URL                                                                                                                                                                                                                                                                                                                                              | **Écriture externe** (Telegram)                                        | Inspection d'URL en service ; bot Telegram                                                                                         | À chaque inspection                                   |
| `CONTROLE_PUBLICATION_ENABLED`       | worker     | V5-1 : ~60 s après CHAQUE publication (article, actualité, connaissance, Q&R, fiche équipe, vidéo, épingle, image de la banque), contrôle de la page : 200, robots, canonique, JSON-LD, présence dans le bon plan ; **alerte Telegram** au premier écart (une par page et par 24 h)                                                                                                                                | **Écriture externe** (Telegram)                                        | Bot Telegram ; journal `seo:controle-publication`                                                                                  | ~60 s après la publication                            |
| `SOURCES_SITE_INDEXNOW_ENABLED`      | worker     | **Signale à IndexNow** les pages modifiées par le pilotage (curseur, borné)                                                                                                                                                                                                                                                                                                                                        | **Écriture externe** (IndexNow)                                        | `SOURCES_SITE_ENABLED=true` ; `INDEXNOW_KEY`                                                                                       | Avec `sources-site`                                   |
| `SEO_COHERENCE_PLAN_ENABLED`         | worker     | Contrôle quotidien de 100 % des URL du plan (200, noindex, canonique, redirection, robots.txt) + liens internes cassés ; alerte Telegram « nouvelle incohérence » ; état `seo:coherence-plan`                                                                                                                                                                                                                      | Mesure (lecture du site public, débit borné : 2 requêtes en parallèle) | Aucun                                                                                                                              | Tous les jours 02 h 12 à 06 h 12 (reprise au curseur) |
| `SEO_BATTEMENT_ENABLED`              | worker     | Battement de cœur : écrit un passage par tâche (hash Redis `seo:passages`) et alerte Telegram « tâche allumée sans passage depuis 2 cadences »                                                                                                                                                                                                                                                                     | Mesure (aucune écriture en base)                                       | Aucun                                                                                                                              | Toutes les heures (minute 23)                         |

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

## Contrôle automatique

`tests/unit/ci/pilotage-seo-drapeaux-et-variables-posables.spec.ts` vérifie que chaque
interrupteur de ce tableau est dans la liste fermée du workflow, une seule fois, avec la bonne
cible et une valeur `true`/`false` seulement.
