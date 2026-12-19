À CORRIGER (un seul point, petit)

# Contre-relecture Opus n° 3 de la PR #4088 « Contrôles de cohérence des demandes »

- Tête relue : `043ea805e33ab392a2445762242de8c5c0d251b7` (2 commits sur `main` ; delta relu depuis `ea3bdcd7`, verdict précédent `verdict/4088-opus-2`).
- Je n'ai rien modifié dans la PR. Arbre remis propre après les mutations.

## Ce qui est levé depuis `verdict/4088-opus-2`

- **Constat 1 (trace = erreur Sentry sous les crons)** : levé. `estEntrepriseDeLApporteur` (`src/features/apporteurs-reseau/presentations.ts:310-335`) envoie un message de niveau `info`, étiquette dédiée `coherence_demande`, code `meme-siren` seul, plus rien sous `apporteur-crons`. Le test vérifie canal, niveau et absence de numéro.
- **Constat 2 (affectation forcée)** : levé par une exclusion écrite (`affectation-forcee.ts:17-20`). Le texte invoque une « décision du responsable » : à faire confirmer par Will si ce n'est pas déjà fait, je ne peux pas le vérifier depuis le dépôt.
- **Constat 3 (texte du refus)** : levé. `refus-meme-entreprise.spec.ts:103-118` fige l'égalité du message et de la sortie entière avec le refus par coordonnées.
- **Constat 4 (panne de la trace)** : levé. Décision calculée hors de la trace, trace dans son propre `try`, test « le refus est maintenu ».

## Règles de la consigne

| Règle | État |
| --- | --- |
| Même SIREN que l'apporteur = refus neutre, sans rien révéler | OK : même sortie exacte que le refus par coordonnées, avant toute écriture et avant le registre |
| Deux valeurs vides jamais égales | OK (`recoupement-apporteur.ts:43-45`, 11 tests rouges si on casse) |
| Trace de refus sans donnée personnelle | OK dans les arguments ; réserve faible ci-dessous sur le contexte de requête côté console |
| Panne de lecture couverte par test | **NON** : voir constat 1 |

## Constats

### 1. Panne du calcul de la décision : comportement non figé par un test (à corriger, gravité moyenne)

- **Où** : `src/features/apporteurs-reseau/presentations.ts:316-324`. Si le recoupement lève, le `catch` rend `false`, donc la déclaration **passe** (choix « ouvert en cas de panne »).
- **Preuve** : mutation M1 (`return false` remplacé par `return true` dans ce `catch`) : **les 23 tests restent verts**. Aucun test ne simule une panne à cette étape, ni une panne de la lecture de la fiche de l'apporteur dans `creerPresentation` vue sous l'angle de cette règle. Seule la panne de la **trace** est couverte.
- **Correctif** : un test qui fait lever le recoupement (ou qui rend une fiche illisible) et fige le comportement voulu ; écrire le choix (laisser passer ou refuser) dans l'en-tête de la fonction. Si le choix reste « laisser passer », le dire dans la description de la PR.

### 2. Contexte de requête attaché au message `info` sur le chemin de la console (réserve, faible)

- Sur le formulaire de l'apporteur (`/apporteur/dossier/…`), le corps de la requête est supprimé par `sentry-pii-scrub.ts` avant l'envoi : rien à dire.
- Sur la saisie de rattrapage de la console (`creerPresentationAction`), la route n'est pas dans la liste des requêtes secrètes : le nettoyage générique masque e-mails et téléphones, pas les noms ni le numéro d'établissement saisis. Un événement `info` attaché à cette requête peut donc les porter. Le test ne vérifie que les arguments de `captureMessage`, pas l'événement final.
- **Correctif possible** : émettre la trace dans un `Sentry.withScope` qui retire la requête, ou utiliser une trace d'audit interne portant le seul code.

## Preuves

- `tsc --noEmit` sur tout le dépôt, après `prisma generate` : **0 erreur**.
- Vitest, 3 fichiers liés (`coherence-demande`, `refus-meme-entreprise`, `recoupement-apporteur`) : **23 tests verts**.
- Mutations :

| # | Mutation | Résultat |
| --- | --- | --- |
| M1 | panne du recoupement : refus au lieu de laisser passer | **survit** (constat 1) |
| M2 | panne de la trace : refus annulé | tuée (1 rouge) |
| M3 | deux valeurs vides égales | tuée (11 rouges) |
| M4 | message du refus distinct et révélateur | tuée (2 rouges) |
| M5 | numéro ajouté dans les étiquettes de la trace | tuée (1 rouge) |
| M6 | niveau `error` au lieu de `info` | tuée (1 rouge) |

## Pour passer à BON

Le constat 1 (un test et une phrase). Le constat 2 est souhaitable.
