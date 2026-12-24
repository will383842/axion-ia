# Fusion automatique des corrections SEO (P-autonomie-7)

**Éteinte par défaut.** Tant que la variable GitHub `SEO_FUSION_AUTO` n'est pas exactement `true`, rien ne se passe. Tant que l'App GitHub dédiée n'existe pas, rien ne peut fusionner : le programme le dit et s'arrête, sans essayer un autre jeton.

`GARDE-FOUS.md` § 3 reste vrai : **aucun rôle de l'équipe ne fusionne**. Ici, c'est un programme de `main`, sans IA, qui fusionne avec l'App.

## Ce qui peut être fusionné

| Recette           | Classe | Seul fichier         | Seul changement                                                  |
| ----------------- | ------ | -------------------- | ---------------------------------------------------------------- |
| `absente_du_plan` | A      | `src/app/sitemap.ts` | retirer des lignes `"/chemin",` des pages exclues (20 pages max) |
| `redirection`     | B      | `src/app/sitemap.ts` | ajouter des lignes `"/chemin",` aux pages exclues (10 pages max) |

Tout le reste est refusé : article, texte publié, titre, description, workflow, migration, secret, prix, contrat, garde, test, dépendance. Un texte publié demande toujours un clic du dirigeant.

## Ce que le programme vérifie, dans l'ordre

1. La PR vient d'une branche `seo-equipe/…` de ce dépôt, vise `main`, n'est pas un brouillon.
2. Le propriétaire du dépôt a écrit, seul sur une ligne d'un commentaire, après relecture : `VERDICT-FUSION BON <sha complet> <recette>`. Un `VERDICT-FUSION REFUS <sha complet>` bloque ce commit pour de bon.
3. Toute la CI de ce commit est verte ; les quatre contrôles exigés sont « réussis », pas « sautés ».
4. Le diff de ce commit a la forme du tableau, en 60 lignes au plus.
5. Le site confirme : disjoncteur armé et non déclenché, recette éprouvée sur ce type de page et jamais nuisible, pages qui ont vraiment le défaut ; en classe B, pages témoins déjà figées.
6. Aucune autre fusion en cours, et moins d'une fusion automatique dans les 24 dernières heures.

La fusion demande à GitHub ce commit exact : si la branche a bougé, GitHub refuse. Chaque décision est gardée par le site (`content_gen_config`, clé `seo_fusion_auto`) et dans le résumé du passage.

## Menaces et réponses

| Menace                                               | Réponse                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| La PR change le contrôle qui la juge                 | Le contrôle est lu sur `main` ; aucun code de la PR n'est récupéré                         |
| Une consigne cachée dans la PR                       | Aucune IA ; seule une forme de lignes fermée passe ; titre et message sont écrits par nous |
| Du code ajouté après la relecture                    | Verdict, CI, diff et fusion portent le même commit                                         |
| Vol de la clé de l'App par un workflow d'une branche | Clé dans l'environnement `fusion-auto`, limité à `main` ; le programme vérifie ce réglage  |
| App trop puissante                                   | Un droit d'écriture de plus que « Contents » : arrêt                                       |
| Deux passages en même temps                          | Un seul passage à la fois chez GitHub, et une seule réservation côté site                  |
| Une recette qui se prouve elle-même                  | Le registre des recettes n'est pas dans les fichiers permis                                |

**Limites connues.** Les sessions écrivent sous le compte du propriétaire : la ligne `VERDICT-FUSION` prouve qu'une relecture a été écrite, pas qui l'a faite. Le « gel » annoncé dans le journal des sessions n'est pas lu : pendant un gel, éteindre `SEO_FUSION_AUTO`.

## Marche à suivre pour le dirigeant (une seule fois, environ 10 minutes)

1. **Créer l'App.** GitHub, photo de profil, Settings, Developer settings, GitHub Apps, New GitHub App. Nom : `axion-seo-fusion`. Adresse : celle du site. Décocher « Active » sous Webhook.
2. **Ses droits.** Repository permissions : « Contents » sur **Read and write**. Ne rien toucher d'autre (« Metadata » en lecture se met tout seul). Surtout pas Workflows, Secrets ni Administration.
3. « Only on this account », puis Create. **Noter l'App ID.**
4. En bas de la page, « Generate a private key » : un fichier se télécharge.
5. **Installer l'App** : Install App, puis « Only select repositories », et choisir le dépôt du site **seulement**.
6. **Créer le coffre.** Dépôt du site, Settings, Environments, New environment, nom exact `fusion-auto`. Sous « Deployment branches and tags », choisir « Selected branches and tags » et ajouter `main`, rien d'autre.
7. **Ranger la clé dans ce coffre** : Add environment secret, nom `SEO_FUSION_APP_CLE`, coller tout le fichier téléchargé, puis supprimer le fichier. Ne jamais la mettre dans les secrets du dépôt.
8. **Ranger l'identifiant** : Settings, Secrets and variables, Actions, onglet Variables : `SEO_FUSION_APP_ID` = l'App ID.
9. **Ne pas encore allumer.** Quand une recette est éprouvée et qu'une relecture sécurité est faite : variable `SEO_FUSION_AUTO` = `true`.

## Arrêter et revenir en arrière

- **Arrêter tout de suite** : supprimer la variable `SEO_FUSION_AUTO`. Pour couper aussi l'App : la désinstaller.
- **Arrêt général** : le disjoncteur de l'équipe, déjà en place, arrête aussi les fusions.
- **Annuler une fusion** : bouton « Revert » de la PR, puis fusion à la main. Il n'y a pas d'annulation automatique.
- **Passage coupé en route** : après 30 minutes, le passage suivant demande à GitHub si la PR est fusionnée et corrige la trace.
