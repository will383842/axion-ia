BON AVEC RÉSERVES

# Relecture PR 4129 — écran « À appeler maintenant » (`equipe.console_appels`)

Tête relue : `095165db16ad9c30df9017170d302db28df1e2c8` (branche `claude/console-appels-c2`, base `claude/console-appels-c1`).
Relecture en lecture seule ; rien n'a été poussé sur la branche de la PR.

## Contrôles lancés (sur les 9 fichiers touchés)

- `tsc --noEmit` : vert. `eslint` : vert. `prettier --check` : vert.
- `vitest` : 5 fichiers, 71 tests, tous verts.
- 3 mutations demandées jouées en local (+1), puis annulées :
  - M1 limite `<=` changée en `<` (`file-appels.ts:179`) : **aucun test ne rougit** (survit) → constat 1.
  - M2 déclarations remplacées de nouveau comptées : 1 test rougit. OK.
  - M3 interrupteur ignoré dans la pastille du menu : 1 test rougit. OK.
  - M4 garde de l'interrupteur retirée dans `page.tsx` : 2 tests rougissent. OK.

## Les huit points

1. **Interrupteur éteint = identique** : OK. Page : même branche qu'avant, une seule lecture d'interrupteurs (deux clés, un `findMany`). Menu : build stub → `ZERO` comme avant ; éteint → `compterDemandesARappeler` puis garde des demandes, mêmes nombres. Réserve mineure : constat 5.
2. **Rôle administrateur côté serveur** : OK. `gardeLectureEchanges` passe avant toute lecture de la page (`page.tsx:60-64`). La pastille du menu (`layout.tsx:439`) est calculée sans contrôle de rôle, comme avant la PR ; voir constat 3.
3. **Lecture seule** : OK. Seuls des `findMany` ; aucun envoi ; liens et `tel:` sans formulaire ni JavaScript client.
4. **Requêtes bornées, filtres** : bornées (1 500 lignes, 5 000 déclarations, 500 occupations, 500 cartes), 6 requêtes fixes, pas de N+1. Heure de Paris, `reprise_at`, contact déclaré : justes. Limite exacte non verrouillée (constat 1), troncature (constat 2).
5. **Pas de statistique par apporteur** : OK. `interdits.spec.ts` le verrouille ; seul le prénom du collaborateur qui a la main s'affiche, sans total ni tri.
6. **Texte déchiffré / note interne** : le téléphone est déchiffré pour le lien « Appeler » et n'est rendu que dans « À appeler ». Aucune note interne ni colonne chiffrée du journal n'est lue. Sur-lecture : constat 4.
7. **Libellés, accessibilité, mobile** : OK. Français simple, cibles de 44 px, couleur + pictogramme, états vide et erreur distincts, aucune occurrence abîmée de « Axion-IA.com ». Détail : constat 6.
8. **Tests** : utiles et nombreux, mais M1 survit (constat 1).

## Constats

1. **MOYENNE** — `src/server/equipe/demandes/file-appels.ts:179`. Le test de la limite exacte (`gardeJusquAt <= maintenant`) n'existe pas : passer à `<` laisse les 36 tests verts. Une demande dont l'heure limite tombe pile à la seconde bascule dans « À appeler » une seconde plus tard sans que rien ne le dise.
   Correctif : ajouter dans `file-appels.spec.ts` un cas avec `gardeJusquAt === maintenant` (attendu : « n'a pas pris la demande à temps ») et un cas à une milliseconde avant (attendu : « Raison non connue. » ou chez l'apporteur).
2. **MOYENNE** — `file-appels.ts:351-353`. La lecture est triée `creeAt asc` puis coupée à 1 500 lignes ; le tri par urgence vient après. Au-delà de 1 500 lignes, ce sont les plus récentes qui sont écartées, alors que le message annonce « les 500 plus urgentes » (`MESSAGE_TRONQUEE`). Une demande récente avec une heure promise dépassée peut manquer, et la pastille du menu aussi.
   Correctif : filtrer en base les demandes sans suite possible, ou dire dans le message que la lecture est partielle (« les plus anciennes ») ; ajouter un test qui place l'urgente dans la queue.
3. **MOYENNE** — `src/server/admin/demandes-nav-counts.ts:130-135` + `layout.tsx:439`. Interrupteur allumé, `lireFileAppels` (jusqu'à 1 500 lignes + 5 requêtes) tourne à chaque affichage de la console, quel que soit le rôle, pour une simple pastille ; l'ancien compte lisait 500 lignes et 1 requête de journaux.
   Correctif : mettre le résultat en cache court (30 s, comme les interrupteurs) ou n'appeler la lecture que si le rôle peut voir les demandes. À vérifier avant d'allumer l'interrupteur.
4. **BASSE** — `file-appels.ts:368-376`. `contactName`, `contactEmail` (chiffrés) et `details` entier sont lus sans servir (seuls `ville` / `city` sont utilisés). Aucune fuite à l'écran, mais des données personnelles inutilement en mémoire.
   Correctif : retirer `contactName` et `contactEmail` du `select`.
5. **BASSE** — `demandes-nav-counts.ts:136-143`. Quand l'interrupteur est éteint et que `compterDemandesARappeler` ou `compterGardesAFaire` échoue dans le `try`, le `catch` rappelle `compterDemandesARappeler` : double appel avant l'erreur. Sans effet sur les nombres.
   Correctif : sortir le calcul de `base` du `try`, comme avant.
6. **BASSE** — `FileAppels.tsx:140,150` : titres écrits en capitales (« À APPELER MAINTENANT ») ; un lecteur d'écran peut les épeler. Écrire en casse normale et passer en capitales par la mise en forme (CSS).
7. **BASSE** — `file-appels.ts:398-402`. La lecture du journal (5 000 lignes) n'a pas de tri : si elle est coupée, le résultat est arbitraire et rien ne l'annonce. Ajouter un `orderBy` et signaler la troncature.

## Conclusion

Aucun défaut bloquant : l'interrupteur éteint ne change ni page, ni compteurs, ni requêtes ; la garde de rôle précède la lecture ; la file est en lecture seule. À corriger avant d'allumer l'interrupteur : constats 1, 2 et 3. Les autres peuvent suivre.
