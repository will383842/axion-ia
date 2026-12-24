# Fusion automatique des corrections SEO (P-autonomie-7)

> **Allumer n'est pas utile pour l'instant (24/12/2026).** Le programme ne sait que remettre au plan du site des pages qui en sont exclues. Or ces pages le sont toutes exprès : `noindex`, redirigées, en 404, déjà dans un autre plan, dont la page de référence est ailleurs, ou purement techniques (préférences cookies). **Aucune page n'est aujourd'hui à remettre au plan** : allumée, la fusion automatique n'aurait rien à faire. À reconsidérer seulement le jour où une page indexable se retrouve exclue par erreur.

**Éteinte par défaut.** Tant que la variable GitHub `SEO_FUSION_AUTO` n'est ni `true` ni `a_blanc` (exactement), rien ne se passe. Tant que `SEO_FUSION_JETON` n'est pas posé sur le site, sa route répond 404 et n'écrit rien. Tant que l'App GitHub dédiée n'existe pas, rien ne peut fusionner : le programme le dit et s'arrête, sans essayer un autre jeton.

`GARDE-FOUS.md` § 3 reste vrai : **aucun rôle de l'équipe ne fusionne**. Ici, c'est un programme de `main`, sans IA, qui fusionne avec l'App.

## Ce qui peut être fusionné

| Recette           | Classe | Seul fichier         | Seul changement                                                  |
| ----------------- | ------ | -------------------- | ---------------------------------------------------------------- |
| `absente_du_plan` | A      | `src/app/sitemap.ts` | retirer des lignes `"/chemin",` des pages exclues (20 pages max) |

Classe A seulement (décision D3 du dirigeant) : la classe B n'existe pas dans le programme, et aucun réglage ne l'ouvre. Tout le reste est refusé : article, texte publié, titre, description, workflow, migration, secret, prix, contrat, garde, test, dépendance. Un texte publié demande toujours un clic du dirigeant.

## Ce que le programme vérifie, dans l'ordre

1. La PR vient d'une branche `seo-equipe/…` de ce dépôt, vise `main`, n'est pas un brouillon.
2. Le propriétaire du dépôt a écrit, après relecture, un commentaire qui contient **cette seule ligne, rien avant, rien après, jamais modifié** : `VERDICT-FUSION BON <sha complet> <recette>`. Toute autre ligne de sa main qui parle de `VERDICT-FUSION` vaut **refus** et bloque ce commit pour de bon, même mal écrite, citée ou cachée ; sauf si elle cite le sha complet d'un autre commit. Pour refuser, toujours écrire `VERDICT-FUSION REFUS <sha complet>`, avec le sha du commit refusé : un refus sans le mot `VERDICT-FUSION`, ou qui ne cite que le sha d'un autre commit, n'est pas lu. Les commentaires sont relus juste avant la réservation : un refus arrivé entre-temps compte. En cas d'erreur de frappe dans un BON, il faut un nouveau commit.
3. Toute la CI de ce commit est verte ; les quatre contrôles exigés sont « réussis », pas « sautés ».
4. Le diff de ce commit a la forme du tableau, en 60 lignes au plus. Les deux versions du fichier sont relues en entier : seul le bloc `EXCLUDED_FROM_INDEX` a changé.
5. Chaque page est relue **en ligne** : réponse 200 sans redirection, page entière, le mot `noindex` nulle part (en-tête, balise, texte, script, commentaire), une seule adresse de référence, égale à elle-même. La page doit venir du commit de `main` lu par le programme (en-tête `x-axion-build-sha`) ; sinon arrêt, le temps que la mise en ligne finisse. Dans le doute, c'est un refus : une page dont le texte parle de `noindex` se remet au plan à la main.
6. Le site confirme : disjoncteur armé et non déclenché, recette éprouvée sur ce type de page et jamais nuisible, pages qui ont vraiment le défaut.
7. Aucune autre fusion en cours, et moins d'une fusion automatique dans les 24 dernières heures.

La fusion demande à GitHub ce commit exact : si la branche a bougé, GitHub refuse. Chaque décision est gardée par le site (`content_gen_config`, clé `seo_fusion_auto`) et dans le résumé du passage.

## Menaces et réponses

| Menace                                               | Réponse                                                                                                                                                                      |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| La PR change le contrôle qui la juge                 | Le contrôle est lu sur `main` ; aucun code de la PR n'est récupéré                                                                                                           |
| Une consigne cachée dans la PR                       | Aucune IA ; seule une forme de lignes fermée passe ; titre et message sont écrits par nous                                                                                   |
| Du code ajouté après la relecture                    | Verdict, CI, diff et fusion portent le même commit                                                                                                                           |
| Vol de la clé de l'App par un workflow d'une branche | Clé dans l'environnement `fusion-auto`, limité à `main` ; le programme vérifie ce réglage, et un premier job s'arrête en rouge si la clé est aussi dans les secrets du dépôt |
| App trop puissante                                   | Un droit d'écriture de plus que « Contents », ou une App installée sur tous les dépôts : arrêt                                                                               |
| Un verdict caché, cité, ou modifié après coup        | Le commentaire entier est la ligne, et n'a jamais été modifié ; sinon refus                                                                                                  |
| Le jeton de l'équipe conclut une réservation         | La route a son propre jeton, `SEO_FUSION_JETON` ; égal à celui de l'équipe, il est refusé                                                                                    |
| Une action GitHub remplacée par une autre            | Les actions de ce fichier sont épinglées par commit                                                                                                                          |
| Deux passages en même temps                          | Un seul passage à la fois chez GitHub, et une seule réservation côté site                                                                                                    |
| Une recette qui se prouve elle-même                  | Le registre des recettes n'est pas dans les fichiers permis                                                                                                                  |

**Limites connues.** Les sessions écrivent sous le compte du propriétaire : la ligne `VERDICT-FUSION` prouve qu'une relecture a été écrite, pas qui l'a faite. Un commentaire supprimé ne se voit plus ; un refus écrit ailleurs que dans la conversation de la PR (revue, ligne de code) n'est pas lu. Le « gel » annoncé dans le journal des sessions n'est pas lu : pendant un gel, éteindre `SEO_FUSION_AUTO`.

## Marche à suivre pour le dirigeant (une seule fois, environ 10 minutes)

1. **Créer l'App.** GitHub, photo de profil, Settings, Developer settings, GitHub Apps, New GitHub App. Nom : `axion-seo-fusion`. Adresse : celle du site. Décocher « Active » sous Webhook.
2. **Ses droits.** Repository permissions : « Contents » sur **Read and write**. Ne rien toucher d'autre (« Metadata » en lecture se met tout seul). Surtout pas Workflows, Secrets ni Administration.
3. « Only on this account », puis Create. **Noter l'App ID.**
4. En bas de la page, « Generate a private key » : un fichier se télécharge.
5. **Installer l'App** : Install App, puis « Only select repositories », et choisir le dépôt du site **seulement**.
6. **Créer le coffre.** Dépôt du site, Settings, Environments, New environment, nom exact `fusion-auto`. Sous « Deployment branches and tags », choisir « Selected branches and tags » et ajouter `main`, rien d'autre.
7. **Ranger la clé dans ce coffre** : Add environment secret, nom `SEO_FUSION_APP_CLE`, coller tout le fichier téléchargé, puis supprimer le fichier. Ne jamais la mettre dans les secrets du dépôt. Au même endroit, second secret `SEO_FUSION_JETON` : un mot de passe neuf de 32 caractères au moins, différent de `SEO_EQUIPE_JETON`. Poser la même valeur dans Coolify, à la main, sur le site seulement (le workflow qui pose les variables passe par les secrets du dépôt : ne pas l'utiliser ici).
8. **Ranger l'identifiant** : Settings, Secrets and variables, Actions, onglet Variables : `SEO_FUSION_APP_ID` = l'App ID.
9. **Ne pas encore allumer** : voir l'encadré en haut. Le jour venu, une relecture sécurité faite, d'abord `SEO_FUSION_AUTO` = `a_blanc`, et lire le résumé d'au moins deux passages : tout y est jugé, sauf la réponse du site à l'étape 6 (disjoncteur, recette éprouvée, plafond), et rien n'est écrit.
10. Quand une recette est éprouvée et que les passages à blanc sont bons : variable `SEO_FUSION_AUTO` = `true`.

## Relancer un passage

**Toujours lancer un passage neuf, jamais « Re-run »** : onglet Actions, « SEO · fusion automatique », « Run workflow », branche `main`. « Re-run » rejoue le programme de l'époque, sans les corrections faites depuis.

## Arrêter et revenir en arrière

- **Arrêter tout de suite** : supprimer la variable `SEO_FUSION_AUTO`. Retirer aussi `SEO_FUSION_JETON` de Coolify ferme la route du site. Pour couper aussi l'App : la désinstaller.
- **Arrêt général** : le disjoncteur de l'équipe, déjà en place, arrête aussi les fusions.
- **Annuler une fusion** : bouton « Revert » de la PR, puis fusion à la main. Il n'y a pas d'annulation automatique.
- **Passage coupé en route** : après 30 minutes, le passage suivant demande à GitHub si la PR est fusionnée et corrige la trace. Rien n'est planifié : une alerte Telegram part à chaque échec, et il faut lancer un passage neuf à la main (« Run workflow », jamais « Re-run ») avec « à blanc » décoché.
