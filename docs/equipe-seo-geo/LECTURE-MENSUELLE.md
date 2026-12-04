# Lecture mensuelle dans le navigateur — fiche fixe (lot 20)

> Une fois par mois, une session Claude Code **sur le poste de Williams**, avec Claude in Chrome, ouvre la Search Console déjà connectée et **lit** les onglets sans API. Elle remplit cette fiche, puis la dépose dans la console (formulaire validé par `src/server/seo-pilotage/ecran/lecture-manuelle.ts`).

## Interdits

- **Lire seulement.** Ne jamais cliquer « Demander un réexamen », « Nouvelle demande de suppression », « Valider la correction », ni modifier un utilisateur. Ces gestes sont humains.
- Aucun mot de passe Google dans une session ni dans un fichier.
- Le mot « Grenoble » n'apparaît dans aucune note ni réponse (le dépôt est refusé).
- **Poste éteint, onglet illisible, doute** : la ligne est **« non lue »**. Jamais « rien à signaler » par défaut.

## Les 10 lignes (toutes obligatoires ; l'API Bing n'est pas confirmée comme exposant « AI Performance » : lecture manuelle jusqu'à preuve du contraire)

Chaque ligne a un statut : `rien_a_signaler` (lu, vraiment rien), `a_signaler` (note obligatoire), `non_lue`.

| Clé                   | Onglet Search Console                   | Que lire                                                                 | Alerte si                                |
| --------------------- | --------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------- |
| `actions_manuelles`   | Sécurité et actions manuelles           | Actions manuelles                                                        | Toute action présente                    |
| `securite`            | Sécurité et actions manuelles           | Problèmes de sécurité                                                    | Tout problème listé                      |
| `suppressions`        | Suppressions                            | Demandes en cours                                                        | Toute demande que Williams n'a pas faite |
| `videos`              | Vidéos                                  | Pages vidéo indexées / exclues et motifs                                 | Chute ou nouveau motif d'exclusion       |
| `exploration`         | Paramètres → Statistiques d'exploration | Erreurs serveur, temps de réponse                                        | Hausse des erreurs                       |
| `liens_csv`           | Liens → export CSV                      | Pages les plus liées, liens externes inattendus                          | Lien suspect                             |
| `utilisateurs`        | Paramètres → Utilisateurs               | Liste des propriétaires et utilisateurs                                  | Utilisateur inconnu                      |
| `bing_ai_performance` | Bing Webmaster Tools → AI Performance   | Citations par les réponses d'IA de Bing, pages citées                    | Chute ou page clé absente                |
| `associations`        | Paramètres → Associations               | Comptes liés (Analytics, YouTube, etc.)                                  | Association inconnue                     |
| `emails_google`       | Boîte de réception de la Search Console | Messages de Google sur le site (sécurité, indexation, actions manuelles) | Tout message non traité                  |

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
