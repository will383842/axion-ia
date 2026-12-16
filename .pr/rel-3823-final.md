VERDICT : BON

# Relecture finale de la PR 3823 (`feat/page-provisoire`, page provisoire d'un collaborateur)

Date : 2026-12-16. Dépôt public : aucune donnée réelle, aucun secret, aucun montant.
Tête relue et corrigée : `b7f21dd4` (branche `feat/page-provisoire`). La PR reste en **brouillon** ; rien n'a été fusionné.

## Ce qui a été fait

1. `origin/main` fusionnée dans la branche (commit de fusion, sans réécrire l'historique, aucun conflit).
2. Relecture du diff sur ces points : exactitude, accès limité au dossier du lien, consentement, retrait, effacement, interrupteurs `equipe.*`. Une seconde relecture indépendante a porté sur la sécurité et le consentement.
3. Défauts du rapport de recette `origin/verdict/recette-3823:.pr/recette-page-provisoire.md` : état de chacun ci-dessous. Chaque correction a son test et son commit, poussé sur la même branche, sans `--no-verify`.

## Défauts de la recette

| Défaut                                                       | État                                                                                                                                                                                                                                                                                                     | Commit     |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| D1 : prénom et nom lus chiffrés, aucune page jamais créée    | **Corrigé** : déchiffrés avant la règle du prénom. Le faux `decryptPii` du test rend désormais le clair d'un chiffré, ce qui rend le défaut visible.                                                                                                                                                     | `85dc5daa` |
| D2 : « Écrire à » refuse tout (ville `null`)                 | **Déjà corrigé sur `main`** (#3861, schéma équipe qui accepte `null`), apporté par la fusion                                                                                                                                                                                                             | —          |
| D3 : la page du département ne montre pas la personne        | **Corrigé** : section « Ont rejoint l'équipe récemment » (prénom, ville si l'accord la porte, lien). Elle est lue sous l'étiquette de la carte, reste vide si les interrupteurs sont éteints, et n'entre pas dans l'`ItemList`, puisque les pages sont en `noindex`.                                     | `ec1040f4` |
| D4 : impossible de retirer sa page depuis l'espace           | **Déjà corrigé** sur la branche (`4c975ce6`) ; voir aussi le correctif 4 ci-dessous                                                                                                                                                                                                                      | —          |
| D5 : « Carla, à Rhône »                                      | **Corrigé** : « dans le Rhône », « dans l'Isère », « à Paris » ; avec la ville, « à Annecy (Haute-Savoie) »                                                                                                                                                                                              | `a6a376a0` |
| D6 : la carte garde la personne jusqu'à 1 h après extinction | **Corrigé** : la commande des interrupteurs, pour `equipe.page_provisoire` et `equipe.provisoire_sur_carte`, passe par `/api/internal/revalidate`. Elle revalide l'étiquette de la carte, `/fr/equipe`, l'accueil, chaque page provisoire et les pages de sa zone, par lots de 25. Un échec est affiché. | `9642d7bc` |
| D7 : le retrait par la console est dans l'onglet « Fin »     | Information, non traitée                                                                                                                                                                                                                                                                                 | —          |

## Défauts trouvés à la relecture et corrigés

1. **Grave (données personnelles).** « Ma page » réécrit le lieu de la fiche dès l'envoi, avant toute validation. La page provisoire, son point de carte et la page du département lisaient ces colonnes. Une personne qui avait accepté « département seul » voyait donc sa commune publiée. Désormais, le département vient de l'accord, et la ville n'apparaît que si l'accord la portait. Commit `c2124607`.
2. Effacement d'une page provisoire : l'adresse pouvait être redonnée à une autre personne, puisque l'empreinte n'était notée que si `publishedAt` était posé. L'empreinte est maintenant notée aussi quand `provisoireEnLigneAt` est posé. Commit `15885da2`.
3. Une ancienne adresse provisoire redirigeait encore (308) alors que la page était éteinte, retirée ou expirée, ce qui dévoilait le prénom et le lieu. La redirection n'a plus lieu que si la page est visible. Commit `b7f21dd4`.
4. « Retirer ma page » n'était proposé dans l'espace que si `showOnMap` était vrai. Il est désormais proposé dès que la page provisoire est en ligne. Commit `6ef5e1d4`.
5. Classe CSS collée (`sm:text-4xlmb-8`) sur le titre « Écrire à ». Commit `66a67abb`.

## Vérifié et BON

- **Accès** : chaque action de l'espace passe par le lien vérifié (`lireDossierParLien`, ou `contexte()` / `lireDossierOuAccueil`). La cible vient toujours du dossier vérifié, jamais d'une valeur envoyée par le navigateur. La console passe par `executer`.
- **Consentement** : la case est décochée au départ (`CHOIX_PAGE_PROVISOIRE_VIDE`). Le serveur exige `"1"` et l'interrupteur allumé, puis revérifie le département et la commune. La preuve enregistrée comprend l'horodatage, la version et l'empreinte SHA-256 du texte, l'empreinte de l'IP, le navigateur, le département et le code INSEE.
- **Interrupteurs éteints** : la page, « Écrire à », la carte, la page du département, le QR, la case à la signature et désormais l'ancienne adresse n'affichent rien. Seul le lien « Retirer » de l'espace reste visible, ce qui est sans risque.
- **Fuites** : ni nom de famille, ni e-mail, ni téléphone, ni valeur `enc:v…` dans les pages, les métadonnées, le JSON-LD ou la page du département.

## Tests

- Local : les 125 fichiers de test touchés par la PR ou par ces corrections passent (1 495 tests). Le contrôle de types (`tsc --noEmit`) passe à chaque commit.
- CI sur `b7f21dd4` :
  - « Gate A · per-commit » est **vert**.
  - « Gate D » est rouge à cause de l'infrastructure : Docker Hub a refusé le téléchargement de l'image Postgres (`429 Too Many Requests`). Gate D était vert sur `4c975ce6`, et aucune migration n'a été ajoutée depuis. À relancer.
  - « Gate A · couverture » et « Gate B · per-PR » sont rouges par construction tant que la PR est en brouillon. Ils se jouent au passage en « prête ».

## Réserves (à lire avant de passer « prête »)

- Je n'ai pas rejoué de navigateur après ces corrections. La recette réelle date d'avant elles ; seuls les tests unitaires couvrent les nouveaux chemins.
- `preavisOuvert` vaut `resilieAt !== null`, alors que `resilieAt` n'est posé qu'à la date d'effet. En cas de préavis à l'initiative de la société, la page reste donc visible jusqu'à la fin du contrat. C'est conforme au texte (« retirée à la fin de mon contrat »), mais pas aux commentaires D9 de `page-provisoire-regles.ts`. La démission, elle, est traitée à part. À trancher par Will.
- La revalidation par la commande (D6) suppose `NEXT_PUBLIC_SITE_URL` et `REVALIDATE_SECRET` présents dans le conteneur où la commande est lancée (worker). Sans eux, la commande l'affiche et le délai d'une heure s'applique.
- Le libellé « Ont rejoint l'équipe récemment » (D3) est nouveau : il n'est pas encore validé par Will.
