# R41 · Séries datées et conservation des mesures du pilotage SEO (P-mesure-7)

Tout est livré éteint. Interrupteurs : R37.

## 1. Inventaire des instantanés (réécrits à chaque passage, clés de `ContentGenConfig`)

Une ligne par clé : le volume ne grossit pas, mais le passé est perdu.

| Clé                        | Taille d'une ligne                          | Écritures          | Lecteur                           | Série datée            |
| -------------------------- | ------------------------------------------- | ------------------ | --------------------------------- | ---------------------- |
| `seo:sources-site`         | dizaines à centaines de Ko (liste de pages) | 1 par jour         | écran Prospects, dossier d'équipe | oui : totaux           |
| `seo:hote`                 | quelques Ko                                 | 1 par jour         | alertes, dossier d'équipe         | oui : états            |
| `seo:images`               | centaines de Ko (relevé par page)           | 1 par semaine      | écran                             | oui : agrégat par type |
| `seo:coherence-plan`       | jusqu'à des centaines de Ko (écarts)        | plusieurs par jour | corrections, propositions         | oui : compteurs        |
| `seo:tendances-indexation` | quelques Ko (12 points au plus)             | 1 par semaine      | objectifs, dossier d'équipe       | oui : un point         |

Non mis en série (instantanés qui décrivent l'état courant ou un curseur, ou portent déjà leur
historique) : toutes les autres clés `seo:` et `seo_` (alertes, sondes, plans du site, images-poids,
images-plans, robots, veille, liens, volumes, horaire, fiche mensuelle, disjoncteur, passages).
`seo_crux_historique`, `seo:motifs-jour` et `seo_citabilite` gardent leur propre historique borné.

Chaque série datée ajoute au plus une ligne par clé et par jour, de moins de 5 Ko, dans
`seo_series_jour`. Elle ne contient aucun chemin de page.

## 2. Tables qui grossissent

« Lignes par jour » est donné en ordre de grandeur de ce que le code peut écrire, pas en mesure.

| Table                                 | Taille d'une ligne | Lignes par jour              | Lecteur                                       | Conservation                       |
| ------------------------------------- | ------------------ | ---------------------------- | --------------------------------------------- | ---------------------------------- |
| `robot_ia_jours`                      | ~0,1 Ko            | robots × familles de chemins | écran IA, dossier d'équipe, sources de trafic | détail 400 j, puis cumul mensuel   |
| `gsc_inspection_enrichi`              | 0,2 à 8 Ko         | pages inspectées × types     | écran Google                                  | détail 400 j, puis cumul mensuel   |
| `seo_series_jour`                     | < 5 Ko             | 5 au plus                    | (aucun écran encore)                          | détail 400 j, puis cumul mensuel   |
| `seo_series_mois`                     | < 100 Ko           | 1 par clé et par mois        | (aucun écran encore)                          | sans limite                        |
| `gsc_page_jours`                      | ~0,2 Ko            | pages avec impressions       | écrans, opportunités, mesures                 | sans limite                        |
| `gsc_apparence_jours`                 | ~0,1 Ko            | types d'apparence            | écran Google                                  | sans limite                        |
| `gsc_page_requete_jours`              | ~0,1 Ko            | couples page × requête       | détecteurs                                    | 90 j, cumul par semaine (existant) |
| `gsc_page_requete_semaines`           | ~0,1 Ko            | couples par semaine          | détecteurs                                    | 25 mois (existant)                 |
| `gsc_requetes`                        | < 1 Ko             | requêtes nouvelles           | détecteurs                                    | texte retiré si rare (existant)    |
| `gsc_import_runs`                     | ~0,1 Ko            | 1 par jour et type           | ingestion                                     | sans limite                        |
| `gsc_inspections`                     | < 10 Ko            | changements d'état           | indexation                                    | sans limite                        |
| `seo_opportunites`                    | ~1 Ko              | détections par semaine       | écran                                         | sans limite                        |
| `seo_modifications`                   | quelques Ko        | écritures proposées          | journal, mesures                              | sans limite (retour arrière)       |
| `seo_url_connues`                     | ~0,5 Ko            | adresses nouvelles           | inventaire                                    | sans limite                        |
| `seo_motifs_jour`                     | ~0,1 Ko            | motifs × familles            | écran, alertes                                | sans limite                        |
| `bing_pages_semaine`                  | ~0,2 Ko            | pages par semaine            | écran IA et Bing                              | sans limite                        |
| `geo_panel_reponses`                  | ~2 Ko              | questions posées             | écran IA                                      | sans limite                        |
| `seo_pages_empreintes`                | ~0,3 Ko            | pages nouvelles              | plans du site                                 | sans limite                        |
| `seo_equipe_depenses`                 | ~0,5 Ko            | passages d'équipe            | plafonds                                      | sans limite (jamais supprimée)     |
| `seo_imports_gsc`, `seo_deploiements` | ~0,5 Ko            | à l'événement                | écran, mesures                                | sans limite                        |

## 3. Politique de conservation

1. **Aucune donnée de personne n'est purgée** par cette mécanique. Elle ne touche que
   `robot_ia_jours`, `gsc_inspection_enrichi` et `seo_series_jour`, trois tables de mesures
   techniques. Toute table portant une donnée de personne en est exclue.
2. Détail de ces trois tables : **400 jours**. Seul un mois entièrement plus ancien part.
3. **Cumul avant purge** : le cumul du mois est calculé, écrit, relu et vérifié dans la même
   transaction que la suppression. Au moindre écart, rien n'est supprimé. Un cumul posé moins de
   7 jours après la fin du mois est recalculé au passage suivant (des jours sont encore relus).
4. Un mois purgé est scellé (`purge_le`) : son cumul n'est plus réécrit. Du détail qui y
   réapparaîtrait reste en place et le journal signale une anomalie.
5. Les cumuls mensuels sont conservés sans limite.
6. Ce que le cumul garde : robots, le nombre de jours relevés et la somme par robot, famille et
   famille de chemins ; résultats enrichis, la dernière visite du mois de chaque page, totalisée par
   type (le détail par page est perdu) ; séries, le dernier relevé du mois.
7. Toute autre table : aucune purge nouvelle. Les purges déjà en place (détail Search Console,
   `ingestion/purge.ts`) sont inchangées.

L'ancienne suppression à 400 jours de `robot_ia_jours` (sans cumul, dans la collecte) est retirée :
tant que la purge est éteinte, rien n'est supprimé.

## 4. Allumer

1. Migration vérifiée en base après la mise en ligne.
2. `SEO_SERIES_DATEES_ENABLED` (worker).
3. Avant la première purge : `SEO_CONSERVATION_A_BLANC_ENABLED`, lire au journal du worker
   « conservation (a_blanc) : … purgeable(s) », puis l'éteindre.
4. `SEO_CONSERVATION_PURGE_ENABLED`. Tout passe par la tâche `purge` (dimanche), qui demande
   `CONTENT_PILOTAGE_SEO`. Aucune tâche nouvelle : le battement la surveille déjà.
