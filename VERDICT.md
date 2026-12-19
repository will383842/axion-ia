# Verdict de relecture : PR #4093 (lecteurs du régime appel)

- **Tête relue** : `888ac5c6c92172cf199070a514d69df1eaa1a873` (branche `claude/lecteurs-regime-appel`, PR en brouillon)
- **Comparée à** : `origin/main` = `02e54d9662`, diff à trois points (base de fusion `f1f4846a01`), 28 fichiers
- **Angle** : données et argent. Relecture seule : la PR n'a pas été modifiée.
- **Date** : 2026-12-19

## VERDICT : À CORRIGER (deux trous du masque des coordonnées, petits et faciles à fermer)

Aujourd'hui rien n'écrit le régime `appel_v4` : la PR ne fait donc rien fuiter en production telle quelle. Mais son
rôle est d'être le lecteur prêt **avant** l'écrivain, et sur ce rôle le masque a deux trous : la ville sort dans
l'espace, et rien ne remasque les coordonnées quand l'heure est passée. À fermer dans cette PR, avant le lot de
l'écrivain. Le reste est bon : l'état de rappel, les régimes existants, la fusion et les deux conteneurs.

## Contrôles lancés (sur la tête `888ac5c6`)

| Contrôle                                                        | Résultat                                                                                                        |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `pnpm prisma:generate`                                          | OK                                                                                                              |
| `tsc --noEmit -p .` (`NODE_OPTIONS=--max-old-space-size=13000`) | OK, 0 erreur (un premier essai lancé en même temps que vitest a été tué faute de mémoire ; relancé seul : vert) |
| `vitest related --run` sur les fichiers non-test du diff        | **83 fichiers, 884 tests, tous verts**                                                                          |
| `git merge-tree origin/main 888ac5c6`                           | aucun conflit avec `main` à jour (6 commits de plus depuis la fusion)                                           |

## Constats

### C1 (À CORRIGER) : la ville du client sort dans l'espace de la personne, même masquée

- **Où** : `src/app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts:212` (`ville: chaine(d.ville)`, sans test du
  masque) ; affichée par `demandes/VueDemandes.tsx:134` et `_v10/VueDemandesV10.tsx:90` et `:156`.
- **Scénario** : une demande `appel_v4` pas encore prise (ou d'un régime inconnu) arrive dans l'espace. Nom,
  entreprise, téléphone, e-mail et message sont bien masqués, mais la ville du client s'affiche. L'export de la même
  personne, lui, la masque (`acces-collaborateur.ts`, `ville: masque ? null : …`) : les deux vues divergent alors que
  le masque se dit « unique ». La nouvelle carte « appel » de `main` (#4094, `appel/contrat-appel.ts`) range d'ailleurs
  la ville dans les coordonnées masquées.
- **Note** : l'écart existe déjà sur `main` pour `garde_v3`. Il n'est pas introduit par la PR, mais la PR étend le
  masque à deux nouveaux cas sans le fermer.
- **Correctif** : `ville: masque ? null : chaine(d.ville)` dans `lecture.ts`, plus un test dans
  `lecture-masque-regimes.spec.ts` qui exige `ville === null` pour `appel_v4` non pris, pour un régime inconnu et pour
  `garde_v3` non acceptée (le jeu d'essai porte déjà une ville).

### C2 (À CORRIGER) : après l'heure limite, les coordonnées restent visibles tant que rien n'a écrit la reprise

- **Où** : `src/lib/equipe/masque-coordonnees.ts:28` :
  `return !(appel.appelPrisAt && !appel.repriseAt)` : le masque ne regarde ni l'heure limite ni l'horloge.
- **Scénario** : la personne clique « Je prends » (`appelPrisAt` posé), l'option ou l'essai arrive à échéance
  (`appelJusquAt` passé), personne n'a appelé. `etatRappel` rend bien la demande à l'équipe, mais la personne voit
  encore nom, téléphone, e-mail et message, dans l'espace comme dans l'export, jusqu'à ce qu'un passage écrive
  `repriseAt`. Or aucun passage de cette PR ne l'écrit pour `appel_v4` (`passerRegimesInconnus` l'exclut,
  `passerEcheances` ne lit que `garde_v3`). Si le worker de l'écrivain est en retard, en panne ou plus ancien que
  l'app (fenêtre app↔worker d'AGENTS.md), les coordonnées restent ouvertes sans limite.
- **Correctif** : passer à la fonction l'heure de lecture et les champs de l'appel, et masquer `appel_v4` sauf si
  `appelPrisAt` est posé, `repriseAt` vide, et (`rappelPersonneAt` posé, ou `appelJusquAt` strictement à venir).
  Exactement à l'heure = échu, comme `etatRappel`. Mêmes champs à ajouter au `select` de `lecture.ts` (déjà lus) et
  d'`acces-collaborateur.ts` (`appelJusquAt`, `rappelPersonneAt` déjà lu). Tests : prise + option à venir → visible ;
  prise + option échue sans reprise → masqué ; exactement à l'heure → masqué ; contact posé → règle à trancher
  et à écrire.

### C3 (réserve) : « e-mail non remis » n'est pas lu pareil dans l'espace et dans la console

- **Où** : `lecture.ts:120-125` ne cherche les e-mails rebondis que pour les lignes à `fenetreRappelFinAt` ouverte ; une
  ligne `appel_v4` n'en a pas, donc `emailNonRemis` y vaut toujours faux. La file (`file-rappel.ts`) et la pastille
  (`demandes-nav-counts.ts`) le lisent pour toutes les lignes.
- **Scénario** : offre ouverte, e-mail à la personne rebondi. Console : « à l'équipe » (étape 6 sautée). Espace :
  « fenêtre », la personne croit avoir la main. Rien ne disparaît (l'équipe la voit et la compte), mais les deux écrans
  se contredisent.
- **Correctif** : ajouter au filtre `ouvertes` les lignes `appel_v4` dont `gardeJusquAt` est à venir, ou noter le choix
  dans le commentaire si c'est voulu.

### C4 (réserve, hors code) : l'ordre de mise en ligne n'est tenu par rien

La PR le dit elle-même : sur `main`, une ligne `appel_v4` n'est ni masquée ni sautée par les relances. Ce n'est
qu'une phrase de description. Correctif : dans le lot de l'écrivain, un test ou une garde qui refuse d'écrire
`appel_v4` tant qu'un interrupteur dédié est éteint, et l'allumer seulement quand l'app et le worker servent un commit
qui contient cette PR (vérifier les deux, cf. AGENTS.md « Vérifier un atterrissage demande DEUX contrôles »).

## Points vérifiés et bons

**(1) `etat-rappel.ts`** (`src/lib/equipe/etat-rappel.ts`, bloc après « pas joint »)

- `appelPrisAt` ne décide d'aucun état : il n'est lu que par le masque et les libellés. « Rappelé » vient seulement
  de `rappelPersonneAt` ou de l'issue « joint » de l'équipe. Bon.
- Option ou essai échu (`appelJusquAt` passé, exactement à l'heure compris) → étape 7, à l'équipe, tour daté de
  `appelJusquAt`. Bon.
- Offre ouverte (heure limite à venir, e-mail remis) → phase « fenêtre », rang 3 : pas comptée dans la pastille, pas
  en alerte. Bon.
- Aucune disparition : toute ligne `appel_v4` ou de régime inconnu finit en fenêtre, à l'équipe, relance, rappelée ou
  terminée ; la file lit toutes les lignes de 30 jours et la pastille compte « à l'équipe » et « alerte » avec la même
  fonction que la file. Un régime inconnu ne passe jamais par la fenêtre.
- `relances.ts` : `offreOuOptionOuverte` suit le même ordre (reprise, contact, issue de l'équipe passent avant) ; la
  ligne sautée n'a aucun arrêt posé et la pagination avance quand même. Bon.

**(3) Régimes existants et régime inconnu**

- Régime vide et `garde_v3` : `etatRappel`, masque, file, libellés console, `enregistrer.ts` (`null` → faux comme
  l'ancien `false`), `reprendreLaMainDemande` et boutons des deux vues : chemins identiques. `appelPrisAt` n'est écrit
  nulle part, donc le nouveau libellé console ne touche aucune ligne existante.
- `indiquerEssaiPersonneAction` refuse désormais tout régime non vide (avant : `garde_v3` seulement) : aucun changement
  pour les lignes vides.
- Régime inconnu : masque toujours fermé, « J'ai parlé » / « J'ai essayé » cachés et refusés, « Reprendre la main »
  caché et refusé. Le filet `passerRegimesInconnus` (`garde.ts`) n'écrit que la reprise et une trace, l'alerte ne
  porte qu'un lien console : aucune donnée personnelle, aucune prise en charge d'entreprise, aucun e-mail.
- Argent : aucun chemin de facturation, de commission ou de réservation n'est touché.

**(2) Alertes** : l'alerte du filet ne porte qu'un lien. L'alerte de reprise existante (salon interne de l'équipe)
garde le prénom de la personne et le nom de l'entreprise, comme avant : rien de nouveau vers la personne ni vers
l'extérieur.

**(4) Fusion `888ac5c6`** (parents `00b774b9` = PR, `f1f4846a` = `main`)

- Fusion rejouée (`git merge-tree`) : un seul fichier en conflit, `src/server/equipe/demandes/relances.ts`.
- Comparé à ses deux parents : `f1f4846a → 888ac5c6` = exactement les trois ajouts de la PR (fonction, 5 champs du
  `select`, ligne `continue`), et `e93dadda → 00b774b9` = les mêmes trois ajouts. Rien de `main` perdu (pagination,
  plafond d'envois, garde du curseur), rien de la PR perdu.
- Seul autre écart avec la fusion automatique : `regime-appel-lecteurs.spec.ts`, deux jeux d'essai qui ajoutent
  `rappelAxionAt` pour suivre la condition de relance de #4090. Correct.
- Les fichiers fusionnés sans conflit sont identiques à la fusion automatique.

**(5) Deux conteneurs**

- Aucune migration, aucune forme de tâche, aucune valeur d'énumération retirée. Les colonnes lues existent déjà sur
  `main` (#4042).
- App neuve + worker ancien, ou l'inverse : sans écrivain, aucune ligne `appel_v4` n'existe, donc aucun écart.
  Un worker neuf reprend seulement les régimes **inconnus de lui**, jamais `garde_v3` ni `appel_v4`. Seule condition :
  C4 ci-dessus, avant l'écrivain.

## En résumé

Corriger C1 et C2 (deux lignes de code et leurs tests), trancher C3, puis la PR est bonne. Garder C4 comme condition
écrite du lot de l'écrivain.
