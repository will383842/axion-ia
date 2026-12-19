# Verdict — relecture argent de la PR #4166

**Verdict : BON AVEC RÉSERVES.**

- Branche relue : `claude/commission-examen-affichage`, **tête relue `9dd5e83f72ff9dae8add8bd31b56202f21fac88b`** (identique à la tête attendue).
- Diff contre `origin/main` (base de fusion), 12 fichiers, +1324 / −18.
- Relecture faite sans modifier la PR. Aucun montant réel, aucun nom, aucun secret dans ce document.

Aucun constat bloquant : la règle d'argent n'a pas bougé, l'affichage lit la même fonction, aucune écriture n'est ajoutée, et le cloisonnement tient. Les réserves portent sur trois trous de tests et deux points de lisibilité.

## Ce qui a été exécuté

| Contrôle | Résultat |
| --- | --- |
| Postgres 16 + pgvector local, `prisma migrate deploy` | schéma à jour |
| Tests unitaires de la PR (2 fichiers) | 22/22 verts |
| Tests d'intégration de la PR sur vraie base (`commission-examen-affichage`, `versement-pendant-un-examen`) | 49/49 verts |
| `tsc --noEmit` (projet entier) | vert |
| ESLint + Prettier sur les fichiers de la PR | verts |
| 10 mutations du code (détail plus bas) | 7 tuées, 3 survivantes |
| Suite complète `src/features/apporteurs-reseau` + `src/app/apporteur` (unitaires) | 723 fichiers, 9549 tests verts (3 ignorés, 6 à écrire) |
| Suite complète `tests/integration/apporteurs` sur vraie base | 7 fichiers, 511 tests verts |

## Les 7 points demandés

### (1) Même règle à l'affichage et au versement : OUI

- `examen-commission.ts` garde **une seule** fonction de lien, `lire()`. Le versement (`facturation.ts:299, 560, 1128, 1350, 1486`) passe par `etatExamenPresentations` / `etatExamenDansTransaction`, qui appellent `lire(db, ids)` **sans** la lecture étendue, puis `reduit()` : exactement la requête et les ensembles d'avant.
- L'affichage (`espace-commissions.ts`, `versements-en-examen.ts`) appelle `detailExamenPresentations` → `lire(db, ids, true)`. La lecture étendue n'ajoute qu'un `OR` sur `coherent` + `controleAt` non nul ; les quatre conditions de lien (régime `appel_v4`, ligne `appelContactId` de CETTE demande, `recueAt = declareAt`, pas d'affectation forcée) restent communes. Une ligne `coherent` ne peut entrer ni dans `enExamen` ni dans `nonRetenues` (branche `else if`, `examen-commission.ts:135-137`).
- Aucune copie divergente trouvée (`grep` de `doute`, `non_retenue`, `etatExamen*`, `detailExamen*` dans `src/`).

### (2) Valeur écrite par l'équipe = valeur lue : OUI (vérifié avec le vrai écrivain)

- Ouverture : `examen-appel.ts:282-289` écrit `controle = CONTROLE_EN_EXAMEN` importé de `appel-equipe.ts:33` (`"doute"`), et pose `controleAt`. Lecture : `examen-commission.ts:26` (`"doute"`).
- Clôture « maintenir » : `examen-appel.ts:320, 338-343` écrit `CONTROLE_COHERENT` (`"coherent"`) avec `controleAt`. Lecture : `CONTROLE_MAINTENU = "coherent"` + `controleAt` non nul (`examen-commission.ts:29, 101`).
- Seul `cloreExamen` pose `controleAt` sur une ligne `coherent` (les autres écrivains de `controleAt` écrivent `non_retenue` : `appel-gestes.ts:472, 616`). La phrase « vérification terminée » ne peut donc pas naître d'un appel jamais examiné.
- Le test d'intégration « avec le VRAI écrivain de l'équipe » appelle `ouvrirExamen` puis `cloreExamen` sur la base et lit l'espace, le parrain et la console : vert.

### (3) Totaux, soldes et statuts : exacts, sans double compte

- Espace apporteur : `presentationsSuspendues` est le même ensemble qu'avant (`enExamen ∪ nonRetenues`) ; le « virement à venir » l'écarte comme avant. La phrase de vérification s'ajoute à la ligne sans changer `etat` ni `montantCents` (`vueLigne`, champ optionnel `verification`).
- Parrain : la part due d'une présentation suspendue n'est plus comptée dans la ligne « Parrainage » (`espace-commissions-assemblage.ts:378-383`), même traitement que le litige déjà en place ; un test compare les deux vues et les trouve identiques.
- Console : une autofacture partiellement retenue garde sa ligne dans « Virements à faire » (total déjà réduit par `lireVirementsAFaire`) et reçoit le bloc d'attente ; une autofacture entièrement retenue apparaît une seule fois, dans `enExamenSeules` (filtre par numéro, `page.tsx`). Pas de double compte du montant : le bloc d'attente n'affiche aucun montant.
- Panne de lecture de l'examen côté espace : la page s'affiche, mais le « virement à venir » est vidé (`espace-commissions.ts:195`) : jamais un montant qui compterait une ligne retenue. Testé (mutation M6 tuée).

### (4) Cloisonnement, aucun motif interne montré : OUI

- `enCours`, `termines` et `limites` sont filtrés sur les présentations de l'apporteur (`espace-commissions.ts:172-178`), et `verificationDe` n'est appelé que pour ses propres présentations (la boucle saute parrainage et primes avant).
- Ni `controleMotif`, ni `demandeDe`, ni le nom de l'agent ne sortent vers l'espace ; les phrases sont des constantes (`textes-verification.ts`). `demandeDe` ne sert qu'à la console.
- Test « deux apporteurs cloisonnés » vert.

### (5) Régime ancien et interrupteurs éteints : rien ne change

- Demandes hors `appel_v4`, présentation forcée, présentation non née de l'appel : ignorées par `lire()` (tests verts, mutation M9 tuée).
- Aucun examen en base : la console fait **une** requête de sondage puis rend une liste vide (testé) ; l'espace reçoit des ensembles vides et la vue ne porte aucun champ `verification` (testé « zéro examen »).
- Table ou colonne absente : `detailExamenPresentations` rend vide comme avant ; `lireVersementsEnExamen` rend vide.
- La PR n'introduit ni ne lit aucun interrupteur. Seul changement de comportement hors examen : une panne de lecture de l'examen ne fait plus tomber l'espace (avant : erreur relancée) — elle vide le virement à venir et signale l'erreur. Direction sûre.

### (6) Lecture seule : OUI

Aucun `create`, `update`, `upsert`, `delete` ni `$executeRaw` ajouté dans le code non-test du diff (recherche sur les lignes ajoutées). `versements-en-examen.ts` ne fait que `findFirst` / `findMany`. Ni alerte, ni e-mail, ni décision automatique.

### (7) Mutations

| # | Mutation | Résultat |
| --- | --- | --- |
| M1 | un examen clos et maintenu compté comme ouvert | **tuée** (4 tests) |
| M2 | retrait du filtre `propres.has` sur `enCours` | survivante — **équivalente** : la boucle n'appelle `verificationDe` que pour les présentations propres (défense en profondeur) |
| M3 | part du parrain en examen recomptée | **tuée** |
| M4 | console : retrait de `litigeDepuis: null` | **survivante** (réserve R1) |
| M5 | phrase de vérification posée sur une commission versée | **tuée** |
| M6 | panne de lecture : virement à venir conservé | **tuée** |
| M7 | « maintenu » sans exiger `controleAt` | **tuée** |
| M8 | date dépassée promise à l'apporteur | **tuée** (unitaire) |
| M9 | affectation forcée ignorée | **tuée** (3 tests) |
| M10 | seuil « limite proche » à 8 jours au lieu de 7 | **survivante** (réserve R2) |

## Réserves (à corriger dans une PR suivante, aucune ne bloque)

**R1 — `src/features/apporteurs-reseau/versements-en-examen.ts:88` : le filtre litige de la console n'est pas testé.**
Scénario : une ligne due à la fois en litige et en examen. Le versement l'écarte (litige). Si le filtre disparaît, la console l'annonce « en attente d'examen » ; après la clôture, elle attendrait encore le litige sans que la console le dise. Correctif : un cas d'intégration « ligne en litige + examen ouvert → absente de la console ».

**R2 — `src/features/apporteurs-reseau/versements-en-examen.ts:140` : la borne des 7 jours n'est pas testée à la limite.**
Scénario : le rappel daté apparaît à 8 jours au lieu de 7 sans qu'aucun test ne rougisse. Correctif : deux cas, limite à J+7 (rappel) et à J+8 (pas de rappel).

**R3 — `src/features/apporteurs-reseau/examen-commission.ts:26, 29` : les valeurs `"doute"` et `"coherent"` sont recopiées, pas importées de l'écrivain** (`appel-equipe.ts:33`, `examen-appel.ts:30`).
Aujourd'hui elles concordent et le test avec le vrai écrivain le prouve. Mais un renommage côté équipe ne casserait la lecture qu'à travers ce seul test d'intégration. Correctif : un test unitaire d'égalité des constantes (l'import direct tirerait du code serveur dans un module atteint par le worker, ce que le fichier évite à dessein).

**R4 — `src/features/apporteurs-reseau/espace-commissions-assemblage.ts:147` : `"suspendue"` est dans `VERIFIABLE`.**
Scénario : commission en litige (suspendue) dont l'examen a été clos et maintenu ; l'apporteur lit « Vérification terminée. Votre commission suit son cours. » sous un statut suspendu. Les deux phrases se contredisent. Aucune donnée fausse, mais un message trompeur. Correctif : retirer `"suspendue"` pour la phase « terminée » (ou de `VERIFIABLE`), avec un test.

**R5 — `src/features/apporteurs-reseau/espace-commissions-assemblage.ts:178` (mineur).**
La date limite est fixée à 12 h UTC du dernier jour. Le dernier jour, après cette heure, l'apporteur lit « Nous revenons vers vous » au lieu de la date, alors que le délai n'est pas encore dépassé. Direction sûre (on ne promet jamais une date passée) ; à documenter ou à aligner sur la fin du jour de Paris.

**Remarque (pas une réserve)** : côté parrain, la part due retenue disparaît de l'espace alors que le PDF de l'autofacture la porte. C'est le même silence que le litige, déjà en place sur `main`, et voulu (« rien n'est dit au parrain ») ; à garder en tête si une réclamation arrive.

## Non vérifié

- Suites de tests hors du réseau d'apporteurs : non jouées.
- Rendu visuel des écrans (console et espace, ancien et V10) : non affiché dans un navigateur ; seuls les tests de rendu de la PR ont tourné.
- Comportement en production (données réelles, volumes) et charge de `detailExamenPresentations(prisma)` sans filtre d'identifiants dans la console : non mesurés.
- `next build`, `bundle:check` : non joués.
- CI de la PR : non lue.
