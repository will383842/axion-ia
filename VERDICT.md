À CORRIGER

# Relecture Opus de la PR #4088 « Contrôles de cohérence des demandes »

- Tête lue : `ea3bdcd74cc7709c7993942a16a7d0d3b4bb77d6` (la tête attendue `ea3bdcd7`), 1 commit sur `main` (`144f2083d7`), 7 fichiers, PR en brouillon.
- Règle relue : pas de commission quand l'apporteur présente sa propre entreprise, **même SIREN seulement** ; refus avant toute écriture, message neutre sans indice ; équipe informée en interne ; e-mail, téléphone et adresse réseau ne sont qu'un signal interne, jamais un refus ; deux valeurs vides ne sont jamais égales.
- Je n'ai rien modifié dans la PR.

## Ce qui est bon

- **Refus avant toute écriture** dans `creerPresentation` (`src/features/apporteurs-reseau/presentations.ts`, l. 432-439) : aucune transaction ouverte, aucun e-mail, registre public non lu. Seules lectures avant le refus : la fiche apporteur et l'avenant.
- **SIREN lu sur la fiche** de l'apporteur, côté serveur (`siren` en `Char(9)` dans le schéma), jamais dans le formulaire. La mutation M10 (SIREN pris dans le formulaire) est tuée.
- **Normalisation** (`src/server/equipe/demandes/recoupement-apporteur.ts`) : non-chiffres retirés, 9 premiers chiffres d'un SIREN ou d'un SIRET, moins de 9 chiffres donnent une valeur vide. Côté entreprise présentée, le SIRET est débarrassé de ses espaces puis validé (14 chiffres, Luhn) avant le contrôle. Un SIRET d'un autre établissement du même SIREN est refusé.
- **SIREN absent d'un côté** : aucun refus (apporteur sans SIREN, SIREN vide, SIREN trop court). Deux valeurs vides ne sont jamais égales (M3 tuée, 11 tests rouges).
- **Pas d'élargissement** au-delà du même SIREN : le refus ne compare que `meme-siren`. Le signal technique (adresse réseau) n'est jamais un refus (M8 tuée).
- **Un test passe par le vrai `creerPresentation`** (`refus-meme-entreprise.spec.ts`), Prisma et services simulés, et prouve l'absence de transaction, d'écriture, de lecture du registre et d'envoi.
- **Course et transaction** : le SIREN de l'apporteur est lu une fois, avant la transaction. Il ne change que par une modification de sa fiche dans la console. Je n'ai pas trouvé de fenêtre de course exploitable.
- **Aucun apporteur légitime bloqué à tort** : seul un SIREN identique à celui de sa fiche déclenche le refus. Les 14 fichiers de tests qui appellent `creerPresentation` ou la déclaration (220 tests) restent verts. Les simulations sans `siren` donnent une valeur vide, donc aucun refus.
- **Les deux changements dans `tests/` se justifient** :
  - `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts` : l'apporteur semé portait `SIREN_ESSAI`, celui de l'entreprise que le test déclare. Sans ce changement, la nouvelle règle refuserait la déclaration.
  - `tests/e2e/apporteurs-ui/outillage/semer.ts` : précaution sans effet. Je n'ai trouvé aucune déclaration d'e2e sur l'ancien SIREN. Le nouveau SIREN (clé de Luhn valide) ne croise pas les SIREN fictifs générés.
- **Comparaison avec l'ancienne version `2b1f630e`** : les fichiers de ce travail (`presentations.ts`, le module de recoupement, les trois specs, `semer.ts`) sont **identiques octet pour octet**. Le changement de fixture d'`isolation-entre-apporteurs.spec.ts` est conservé. Le reste de l'ancienne branche (tests « J'ai parlé / J'ai essayé », e-mails, plan 2027…) est **déjà sur `main`** (#4039 et suivantes). La remise au propre n'a rien perdu d'utile.

## Constats

### 1. Le signal interne est une ERREUR Sentry, rangée sous un cron (à corriger)

- **Fichier** : `src/features/apporteurs-reseau/presentations.ts`, `estEntrepriseDeLApporteur`. L'appel `signalerErreurReseau("coherence meme-siren", new Error("meme-siren"))` passe par `captureWorkerError("apporteur-crons", …)` (`signaler.ts`).
- **Scénario** : chaque refus pour même SIREN crée un événement d'**erreur** Sentry, attribué au worker `apporteur-crons`. Le cas est attendu, ce n'est pas une panne. Il pollue le groupe d'erreurs des crons apporteurs : une vraie panne de ces crons s'y noie, ou le refus est pris pour une panne. La consigne demandait explicitement qu'il ne fasse pas de bruit d'erreur dans Sentry. Côté données personnelles, c'est propre : uniquement le code `meme-siren`, aucun numéro (M6 tuée).
- **Correctif** : informer l'équipe par un canal interne qui n'est pas une erreur. Par exemple un événement de journal ou une trace d'audit qui ne porte que l'identifiant de l'apporteur et le code `meme-siren`, lisible dans la console (compteur « à examiner »). À défaut, un `captureMessage` de niveau `info` avec une étiquette dédiée, hors `apporteur-crons`. Ajouter un test qui vérifie le canal et le niveau.

### 2. Un chemin de création ne passe pas par le contrôle et n'est pas listé (à corriger ou à déclarer)

- **Chemins qui passent par le contrôle** : le formulaire de l'apporteur (`declaration-entreprise.ts` vers `creerPresentation`) et la saisie de rattrapage dans la console (`actions-presentations.ts`, `creerPresentationAction`, vers `creerPresentation`).
- **Chemins qui ne passent pas par le contrôle** :
  - `src/features/apporteurs-reseau/affectation-forcee.ts` (`affecterDeForce`, l. 319) : un geste de la console crée une présentation dans sa propre transaction, sans comparer le SIREN à celui de l'apporteur. **La description n'en parle pas.**
  - `src/server/equipe/demandes/garde-clic.ts` (`reserver`, l. 228) : l'acceptation d'une demande reçue par la page de l'apporteur crée aussi une présentation sans contrôle. **La description le déclare**, avec la page, pour un lot suivant.
- Aucun import ni aucune autre conversion ne crée de présentation : recherche des écritures `presentationEntreprise.create`, `createMany` et `upsert` dans `src`, `scripts` et `prisma`.
- **Scénario** : sur ces deux chemins, une présentation de la propre entreprise de l'apporteur peut encore être créée, donc devenir commissionnable. Pour l'affectation forcée, c'est un geste de l'administration. Il peut être voulu, mais la décision n'est écrite nulle part.
- **Correctif** : soit appeler `estEntrepriseDeLApporteur` dans `affecterDeForce` (refus avant la transaction, message pour la console), soit écrire dans la description et dans l'en-tête du fichier que l'affectation forcée échappe volontairement à la règle, sur décision de Will. Dans les deux cas, ajouter l'affectation forcée à la liste « livré dans un lot suivant » ou « exclu ».

### 3. Aucun test ne fige le texte exact du refus pour même SIREN (à corriger)

- **Fichier** : `src/features/apporteurs-reseau/__tests__/refus-meme-entreprise.spec.ts`, test « le message est neutre ».
- **Scénario** : la mutation M7 remplace le message du refus par un texte qui désigne l'entreprise de l'apporteur. **Les 22 tests restent verts**. Le test vérifie le code `refus` et une liste de mots interdits, mais pas l'égalité avec le message des autres refus. Une régression qui donne un indice passerait.
- **Correctif** : `expect(r.message).toBe(MESSAGE_COORDONNEES_APPORTEUR)` et `expect(r).toEqual(<sortie du refus par e-mail>)`, pour que les deux refus restent identiques.

### 4. Une panne de la trace annulerait le refus (réserve)

- **Fichier** : `presentations.ts`, `estEntrepriseDeLApporteur`. La décision et la trace sont dans le même `try`, et le `catch` rend `false`.
- **Scénario** : si l'appel de trace levait une exception, la présentation passerait. Ce n'est pas exploitable aujourd'hui, car `signalerErreurReseau` ne lève jamais. Mais le test « panne de la trace : ne lève jamais » vérifie seulement l'absence d'exception, pas le refus : la mutation M9 (garder le refus en cas de panne) survit, et le test fige le comportement permissif.
- **Correctif** : calculer la décision hors du `try`, isoler la trace dans son propre `try`, et vérifier dans le test que la fonction rend `true` malgré la panne.

### 5. Message et durée par rapport aux autres refus neutres (réserve, raisonnable)

- Le refus pour même SIREN rend **exactement** la sortie du refus par coordonnées de l'apporteur (même message, même code). Le formulaire de l'apporteur le rend tel quel. Ce message diffère de `MESSAGE_NEUTRE` (« Cette déclaration n'a pas pu être enregistrée. »), celui des refus de conflit, et il répond avant la lecture du registre public, donc plus vite que ces refus-là. Il reste identique en texte et en durée au refus par coordonnées, ce qui me paraît **dans la mesure du raisonnable**. Je le signale parce que la consigne parlait des « autres refus neutres ».
- Dans la console, l'administrateur reçoit « Indiquez les coordonnées de la personne de l'entreprise. » pour un refus qui ne tient pas aux coordonnées. Rien n'indique la vraie cause à l'équipe, puisque la trace interne est aujourd'hui une erreur Sentry (constat 1).
- **Correctif possible** (décision produit) : aligner sur `MESSAGE_NEUTRE` côté apporteur, et donner un motif clair dans la console seulement.

### 6. Écart entre la règle et l'existant sur l'e-mail et le téléphone (préexistant, à trancher)

- **Fichier** : `estCoordonneeDeLApporteur`, déjà sur `main` (« Anti-abus 2026-12 »). La PR ne fait que le réécrire sur le nouveau module, comportement inchangé, ce que la description dit vrai.
- **Scénario** : la règle décidée dit que l'e-mail et le téléphone ne sont qu'un signal interne, jamais un refus. Or l'existant **refuse** quand la personne présentée a l'e-mail ou le téléphone de l'apporteur. Le nouveau module classe d'ailleurs `meme-email` et `meme-telephone` en `certain`, au même rang que `meme-siren`.
- **Correctif** : à faire trancher par Will. Si la règle s'applique aussi à ce cas, passer e-mail et téléphone en `aExaminer` dans une PR séparée. Sinon, écrire l'exception dans la règle.

### 7. Le signal interne e-mail / téléphone / adresse réseau n'est branché nulle part (information)

- `recouperApporteur` sait rendre `aExaminer: ["signal-technique"]`, mais aucun appelant ne lui passe `signalTechnique` ni ne lit `aExaminer`. La description présente le module sans prétendre qu'il est branché : elle reste exacte, mais la partie « signal interne » de la règle n'est pas encore livrée.

## La description de la PR dit-elle la vérité ?

Oui sur ce qu'elle affirme :
- refus avant la lecture du registre ;
- même sortie que le refus par coordonnées ;
- trace par code seulement ;
- 22 tests verts ;
- 3 mutations, que je retrouve tuées (M1, M3 ; la troisième, refus déplacé après le registre, n'a pas été rejouée ici) ;
- tests d'intégration non joués, annoncé honnêtement.

Mais elle **omet** l'affectation forcée (constat 2), et « trace interne » cache qu'il s'agit d'un événement d'erreur Sentry (constat 1).

## Preuves de cette relecture

- `tsc --noEmit` sur tout le dépôt, tête `ea3bdcd7` : **0 erreur**.
- Les trois specs de la PR : **22 tests verts**.
- Les 14 fichiers de tests qui appellent `creerPresentation`, `declarerEntreprise` ou `estCoordonneeDeLApporteur` : **220 tests verts**.
- Tests d'intégration non joués (pas de Postgres ici). La suite large `apporteurs-reseau`, `equipe/demandes` et `app/apporteur` a été interrompue par manque de mémoire, en parallèle de `tsc` : non concluante.
- Mutations (sur les 3 specs de la PR) :

| # | Mutation | Résultat |
| --- | --- | --- |
| M1 | refus pour même SIREN retiré | tuée (3 rouges) |
| M2 | SIREN non tronqué à 9 chiffres | tuée (6 rouges) |
| M3 | deux valeurs vides égales | tuée (11 rouges) |
| M4 | SIREN de moins de 9 chiffres accepté | tuée (1 rouge) |
| M5 | trace interne retirée | tuée (2 rouges) |
| M6 | numéro ajouté dans la trace | tuée (1 rouge) |
| M7 | message du refus qui désigne l'entreprise de l'apporteur | **survit** (constat 3) |
| M8 | signal technique compté comme certain | tuée (1 rouge) |
| M9 | refus gardé si la trace tombe en panne | **survit** (constat 4, comportement non figé) |
| M10 | SIREN de l'apporteur lu dans le formulaire | tuée (2 rouges) |

## Pour passer à BON

Corriger les constats 1, 2 (contrôle ajouté ou exclusion écrite) et 3. Les constats 4 et 5 sont souhaitables. Le constat 6 relève d'une décision de Will, hors de cette PR.
