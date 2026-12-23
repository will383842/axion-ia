# Lecture mensuelle dans le navigateur — fiche fixe (lot 20)

> Une fois par mois, une session Claude Code **sur le poste de Williams**, avec Claude in Chrome, ouvre la Search Console déjà connectée et **lit** les onglets sans API. Elle remplit cette fiche, puis la dépose dans la console (formulaire validé par `src/server/seo-pilotage/ecran/lecture-manuelle.ts`).

## Interdits

- **Lire seulement.** Ne jamais cliquer « Demander un réexamen », « Nouvelle demande de suppression », « Valider la correction », ni modifier un utilisateur. Ces gestes sont humains.
- Aucun mot de passe Google dans une session ni dans un fichier.
- Grenoble : le siège est à Grenoble (décision du 05/12) ; il n'est jamais présenté comme le seul lieu d'activité. Plus aucun mot n'est refusé au dépôt.
- **Exports à déposer chaque mois** : dans la Search Console, onglet « Pages », exporter l'aperçu puis les 3 plus gros motifs d'exclusion, et les déposer dans Visibilité › Google (formulaire « Déposer un export de la Search Console »). La ligne `pages_motifs` dit lesquels ont été déposés.
- **Poste éteint, onglet illisible, doute** : la ligne est **« non lue »**. Jamais « rien à signaler » par défaut.

## Les 17 lignes (toutes obligatoires ; l'API Bing n'est pas confirmée comme exposant « AI Performance » : lecture manuelle jusqu'à preuve du contraire)

Chaque ligne a un statut : `rien_a_signaler` (lu, vraiment rien), `a_signaler` (note obligatoire), `non_lue`.

| Clé                      | Onglet Search Console                   | Que lire                                                                                                | Alerte si                                      |
| ------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `actions_manuelles`      | Sécurité et actions manuelles           | Actions manuelles                                                                                       | Toute action présente                          |
| `securite`               | Sécurité et actions manuelles           | Problèmes de sécurité                                                                                   | Tout problème listé                            |
| `suppressions`           | Suppressions                            | Demandes en cours                                                                                       | Toute demande que Williams n'a pas faite       |
| `videos`                 | Vidéos                                  | Pages vidéo indexées / exclues et motifs                                                                | Chute ou nouveau motif d'exclusion             |
| `exploration`            | Paramètres → Statistiques d'exploration | Erreurs serveur, temps de réponse                                                                       | Hausse des erreurs                             |
| `liens_csv`              | Liens → export CSV                      | Pages les plus liées, liens externes inattendus                                                         | Lien suspect                                   |
| `utilisateurs`           | Paramètres → Utilisateurs               | Liste des propriétaires et utilisateurs                                                                 | Utilisateur inconnu                            |
| `bing_ai_performance`    | Bing Webmaster Tools → AI Performance   | Citations par les réponses d'IA de Bing, pages citées                                                   | Chute ou page clé absente                      |
| `bing_site_scan`         | Bing Webmaster Tools → Site Scan        | Résultats de la dernière analyse (lecture seule, ne rien lancer) ; aucune analyse du mois = « non lue » | Erreur nouvelle ou en hausse                   |
| `associations`           | Paramètres → Associations               | Comptes liés (Analytics, YouTube, etc.)                                                                 | Association inconnue                           |
| `emails_google`          | Boîte de réception de la Search Console | Messages de Google sur le site (sécurité, indexation, actions manuelles)                                | Tout message non traité                        |
| `pages_motifs`           | Pages (indexation des pages)            | Aperçu et 3 plus gros motifs d'exclusion : exports déposés dans Visibilité › Google                     | Nouveau motif ou forte hausse d'un motif       |
| `signaux_web`            | Expérience → Signaux Web essentiels     | Pages « à améliorer » ou « médiocres », mobile et ordinateur                                            | Toute page médiocre                            |
| `https`                  | Expérience → HTTPS                      | Pages non servies en HTTPS, certificat                                                                  | Toute page non HTTPS                           |
| `ameliorations`          | Améliorations (fil d'Ariane, FAQ, etc.) | Éléments invalides ou avertissements des données structurées                                            | Toute erreur nouvelle                          |
| `valider_correction`     | Pages → motif concerné                  | Motifs corrigés depuis le dernier passage, état des validations en cours                                | Validation échouée ou motif corrigé non validé |
| `parametres_exploration` | Paramètres                              | Propriétaires, exploration, hôte : tout réglage modifié                                                 | Changement non voulu                           |

## Lignes de l'extension équipe 4 (drapeau `SEO_FICHE_EQUIPE4_ENABLED`, éteint par défaut)

Demandées et affichées seulement quand le drapeau vaut `true`. Une fiche déposée avant les lit « non lu ».

| Clé                       | Où                                                      | Que lire                                                                      | Alerte si                                                                      |
| ------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `liens_externes`          | Search Console → Liens → Exporter les derniers liens    | Export déposé hors du dépôt public, nombre de domaines référents              | Domaines référents multipliés par 3 en un mois (jamais de désaveu automatique) |
| `fiche_google_tiers`      | Google Maps                                             | Chercher « Axion-IA.com » : aucune fiche créée par un tiers, on n'en crée pas | Une fiche existe                                                               |
| `discover_ia_generative`  | Search Console → Performances (Discover, IA générative) | Affichages et réglage d'inclusion                                             | Chute ou réglage modifié                                                       |
| `linkedin_post_inspector` | LinkedIn Post Inspector                                 | Aperçu de 3 gabarits de page                                                  | Titre, image ou texte faux                                                     |
| `safesearch`              | Suppressions → filtrage SafeSearch                      | Pages signalées                                                               | Toute page filtrée                                                             |
| `recommandations`         | Search Console → Recommandations                        | Conseils affichés                                                             | Conseil nouveau et sérieux                                                     |
| `rapports_enrichis`       | Search Console → Améliorations                          | Rapports attendus et présents (« Q&R » doit disparaître)                      | Rapport manquant ou inattendu                                                  |
| `annotations_sc`          | Search Console → Performances → annotations             | Coller les mises en ligne, corrections et incidents Google du mois            | Annotations non posées                                                         |

## « Valider la correction » : un geste de Williams

La session lit et note, sans cliquer. Williams clique lui-même « Valider la correction » dans le [rapport Pages](https://search.google.com/search-console/index?resource_id=sc-domain%3Aaxion-ia.com), pour les seuls motifs réellement corrigés (environ 1 min par mois).

Avec `SEO_VALIDER_CORRECTION_ENABLED="true"`, l'onglet « Équipe SEO » liste les motifs dont le nombre d'adresses a baissé d'au moins 30 % dans les 14 jours suivant une correction enregistrée, avec le lien.

## Rappel dans la console

L'onglet « Équipe SEO » affiche un rappel avec la date du dernier passage (celle saisie au dépôt) dès que la fiche a 35 jours ou plus, ou qu'aucune fiche valable n'existe.

## Les 10 questions Copilot

Poser chaque question telle quelle à Copilot de la Search Console et noter la réponse (texte court) :

1. Quelles pages ont perdu le plus de clics ce mois-ci ?
2. Quelles pages ont gagné le plus de clics ce mois-ci ?
3. Quelles requêtes ont une position qui se dégrade ?
4. Quelles pages sont explorées mais non indexées ?
5. Quelles pages sont découvertes mais non explorées ?
6. Y a-t-il des erreurs de serveur dans l'exploration ?
7. Quelles pages ont des problèmes de données structurées ?
8. Quelles pages vidéo sont indexées ou exclues, et pourquoi ?
9. Quelles pages reçoivent le plus de liens externes ?
10. Quelles pages importantes reçoivent très peu de liens internes ?

(Le code fait foi : `QUESTIONS_COPILOT`.)

## Lecture de l'état

- Fiche absente, **vieille de 35 jours ou plus**, ou datée du futur : **tout est « non lu »**.
- Ligne `non_lue` : « non lu ». Ligne `a_signaler` : **alerte** au dirigeant.
- Global : alerte > non lu > rien à signaler.
- Le dépôt est refusé si une ligne ou une réponse Copilot manque : aucune omission ne devient « tout va bien ».
