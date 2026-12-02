# feat(villes): S6-4, fiches locales de 7 villes déjà indexées

## Quoi

Sept villes déjà indexées reçoivent une fiche locale sourcée, avec le circuit existant (`fiches-locales/`, mêmes champs que le lot 1) : **Paris, Saint-Étienne, Villeurbanne, Dijon, Toulon, Reims, Angers**. Elles sont retirées de `VILLES_INDEXEES_SANS_FICHE` (29 → 22). Aucune ville n'est ouverte ni indexée : le périmètre de `villes-indexees.ts` ne bouge pas.

## Choix des villes

Les plus peuplées des indexées sans fiche, **Grenoble exclue** (ville du siège, jamais citée ailleurs ; son nom est un mot interdit des fiches). Les trois suivantes (Le Havre, Nîmes, Aix-en-Provence) **ne sont pas publiées** : voir « Écart au lot de 10 ».

## Données (relevées le 2026-12-02)

- Population et intercommunalité : geo.api.gouv.fr. Établissements et salariés : Urssaf par commune × APE (31/12/2025). Paris : somme des 20 arrondissements (codes 75101 à 75120), comme Marseille et Lyon.
- Secteurs : les 4 premiers par nombre d'établissements (Paris : hors information-communication, déjà affichée à part).
- Institutions (3 à 4 par ville) : uniquement des sites officiels ouverts et lus le 2026-12-02 (réponse 200) ; les rôles reprennent ce que le site dit de lui-même. 23 domaines ajoutés à la liste blanche du test.

## Porte de qualité

Les 7 fiches passent **tous** les critères (≥ 3 secteurs, ≥ 3 institutions, 3 questions, < 30 % de suites de 6 mots communes, ≥ 250 mots propres, ville du siège absente) : aucune n'entre dans `FICHES_SOUS_LE_SEUIL`. Pas de mention de certification ni de financement ; aucune entreprise privée citée ; chaque ville a un texte distinct.

## Écart au lot de 10 (à décider)

Le Havre, Nîmes et Aix-en-Provence n'ont pas de fiche : je n'ai pas pu vérifier trois institutions officielles chacune (sites en 403/Cloudflare, ou domaine détourné : `nimes-aeroport.fr` sert aujourd'hui une page de casino). Publier avec des institutions non lues aurait contredit la règle « chaque source est consultée ». Elles restent dans la liste transitoire ; un lot suivant peut les traiter avec des sources relues à la main.

## Vérifications

- `vitest run src/content/villes src/content/__tests__/derniers-mots-interdits.spec.ts` : 188 tests verts.
- `tsc --noEmit` (avec `--max-old-space-size=8192`, la valeur par défaut manque de mémoire) et `eslint src/content/villes` : propres.
- Tests : `fiches-locales.spec.ts` passe de 10 à 17 fiches (liste blanche étendue) ; `qualite-indexation.spec.ts` vérifie sans modification que la liste transitoire ne contient plus que des villes sans fiche.

## Divers

- `pnpm-lock.yaml` : non touché, aucune réinstallation.
- Rien à propager côté app/worker : contenu statique, aucun contrat partagé.
- Le fichier `.consigne-claude.md` n'est pas commité.
