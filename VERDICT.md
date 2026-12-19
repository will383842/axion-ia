BON

# Relecture PR 4110 — textes purs du résumé du matin et « qui appelle »

**Tête relue :** `7cfa1e11ca2c5b5348a46fff6c64c9d59060ee6b` (branche `claude/textes-demandes-equipe`).
**Base réelle :** `main` (`02e54d9662`). Delta propre : 4 fichiers neufs (`qui-appelle.ts`, `resume-du-jour-texte.ts` et leurs tests), aucun fichier existant modifié, aucun branchement : interrupteurs sans objet, comportement du site inchangé.

## Contrôles joués
- `tsc --noEmit` : vert. `vitest related` : 2 fichiers, 48 tests verts.
- Contrôle à la main : `ligneAxionPause` le 24/12 à 15 h → « à partir de lundi 28/12 9 h » (25 férié, week-end passé). `collaborateur` limite mardi 18 h 30 → « jusqu'à mardi 29/12 18 h 30. Ne pas appeler avant. ».

## Exactitude et heures de Paris
Départ du résumé jour ouvré 9 h inclus – 12 h exclu, minutes lues en `Europe/Paris` (`hourCycle h23`). Période : le lundi couvre vendredi à dimanche, 24/12 → 28/12 vérifié par test. Dans le doute (échec, issue inconnue, date illisible, limite passée ou pile atteinte, prénom vide) : « à vérifier dans la fiche », jamais « ne pas appeler ». Régime éteint : `null`. « Axion-IA.com » écrit en entier partout.

## Mutations (4)
| Mutation | Résultat |
|---|---|
| départ jusqu'à 12 h inclus | rougit |
| limite pile atteinte traitée comme à venir (`qui-appelle.ts`) | rougit |
| prénom vide accepté dans `ligneCollaborateur` | rougit (2 tests) |
| période du lundi sans remonter au dernier jour ouvré | rougit (3 tests) |

## Constats (mineurs, sans blocage)
1. `qui-appelle.ts` `nomPourTexte` : la coupe à 40 caractères peut laisser une espace avant « … » (« …Dupont … »). Correctif : `.trimEnd()` sur la partie coupée avant d'ajouter « … ».
2. `qui-appelle.ts` ligne « Ne pas appeler avant. » : le futur branchement doit rendre `collaborateur` seulement quand l'offre est réellement ouverte ; le type `IssueQuiAppelle` est provisoire (la PR le dit). À revérifier à ce moment-là.
3. Les liens de type `www.` (sans `http`) ne sont pas retirés d'un nom ; sans effet en texte brut.

Textes : français simple, pas de mot technique ni juridique.
