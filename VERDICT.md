# Verdict de relecture — PR #4180 (suites d'un examen d'appel sur la présentation liée)

- **Tête relue** : `e58450948b86d231e7da4f8f2c422e5c29840644` (branche `claude/examen-appel-suites`).
- **Périmètre relu** : les trois commits propres à la PR (`a774486183`, `3d1db5d280`, `e58450948b`), soit le diff
  `47ef81fdd9..e58450948b` (14 fichiers). Écarté : ce qui vient de `claude/filet-propre-entreprise`,
  `claude/console-gestes-equipe` et `claude/commission-examen-affichage` (fusions `53f1a12ac2`, `47ef81fdd9` et avant).
- **Relecture seule** : aucun fichier de la PR modifié.

## VERDICT : À CORRIGER

Le cœur tient : la commission versée n'est jamais modifiée, les écritures sont conditionnelles, l'ordre des verrous ne
croise pas, et les courses principales sont jouées sur un vrai Postgres. Mais un chemin de rattrapage envoie à
l'apporteur un e-mail qui parle d'un manquement constaté pour un avoir qui n'en vient pas (constat 1). La correction
est petite.

## Constats, du plus grave au moins grave

### 1. IMPORTANT — l'avoir neutre régénéré part avec l'e-mail du manquement

- `src/features/apporteurs-reseau/manquement.ts:535-541` (`regenererAvoirsSansPiece`).
- La PR garde le libellé neutre du PDF régénéré (l. 510-517), mais l'envoi qui suit reste
  `prevenir(..., { avoirSeul: true }, ...)`, donc le gabarit `apporteur-manquement`. Sa variante « avoir seul »
  (`src/lib/email/templates/apporteur-demarrage.tsx:433` et `:443-444`) porte le titre « Manquement constaté » et la
  phrase « au sujet du manquement constaté (article 4.5 bis du contrat) ».
- Cas concret : clôture « ne pas retenir » sur une commission facturée non versée, le PDF de l'avoir échoue à
  l'émission (panne du stockage). Au passage suivant, le PDF est refait avec le libellé neutre, puis l'apporteur reçoit
  un e-mail qui lui impute un manquement jamais constaté. Le chemin normal (`appliquerAppelNonRetenu`) n'envoie, lui,
  aucun e-mail : les deux chemins ne disent pas la même chose.
- Le test `suites-examen-appel.spec.ts:734` ne le voit pas : `envoyerEmailArgent` y est remplacé par une fonction vide
  (l. 70) et rien ne vérifie le gabarit.
- **Correctif** : quand `neutre` est vrai, ne pas appeler `prevenir` (même comportement que le chemin normal), ou passer
  par un gabarit existant sans mention de manquement. Ajouter au test une vérification « aucun envoi
  `apporteur-manquement` pour un avoir neutre ».

### 2. MOYEN — l'origine de l'avoir est re-déduite au moment de la régénération

- `src/features/apporteurs-reseau/manquement.ts:554-569` (`avoirDeAppelNonRetenu`).
- Le libellé neutre dépend de l'état lu à la régénération, pas de ce qui s'est passé à l'émission. Il bascule vers le
  libellé « manquement (art. 4.5 bis) » (et l'e-mail du constat 1) si : la lecture de l'examen échoue (le `catch` rend
  faux), une affectation forcée est posée après coup (la présentation n'est plus déduite « non retenue »), ou un
  manquement est constaté plus tard sur la même présentation. Un PDF régénéré doit reprendre le libellé de la pièce
  d'origine.
- **Correctif** : décider sur un fait écrit à l'émission. La trace `commission_apporteur.retenue_appel_non_retenu`
  existe déjà sur la ligne d'origine (`targetId` = l'identifiant lu dans `palier`) : la chercher. En cas de lecture
  impossible, sauter l'avoir pour ce passage (il sera repris au suivant) au lieu de prendre le libellé du manquement.

### 3. MINEUR — trace de libération de reprise qui cite l'article du manquement

- `src/features/apporteurs-reseau/manquement.ts:250-254` (`libererReprisesBloquees`, appelée par `retenir`).
- Appelée depuis `appliquerAppelNonRetenu`, elle écrit au journal le texte fixe « Ligne retenue (art. 4.5 bis) … ».
  Aucune donnée personnelle, mais le journal attribue la retenue à un manquement.
- **Correctif** : passer à `retenir` (puis à la libération) un libellé de trace neutre, ou n'écrire que des codes fermés.

### 4. MINEUR (preuve) — deux gardes de naissance sans test qui les tient

- `src/features/apporteurs-reseau/passage-quotidien.ts:2146` (relecture sous verrou du chemin contrôlé « Société
  première ») et `:2244` / `:2265` (part du parrain sous verrou).
- Retirées une à une, les 27 tests restent verts (voir plus bas). Sans effet sur l'argent : la ligne née serait annulée
  par l'étape `appels-non-retenus` avant l'autofacturation, et la facturation l'exclut déjà. Mais le point (7) n'est
  pas prouvé pour ces deux chemins.
- **Correctif** : ajouter une course « clôture / naissance » qui passe par le chemin contrôlé, et une autre où la
  clôture tombe entre la commission du filleul et la part du parrain.

### 5. OBSERVATION — clôture contre affectation forcée

- `src/server/equipe/demandes/examen-appel.ts:241-258`. La clôture (Serializable, verrou de la demande) lit l'absence
  d'affectation forcée. L'affectation forcée s'écrit sous le verrou du SIREN, en Read Committed. Les deux ne se
  sérialisent pas l'une contre l'autre : une clôture peut passer la présentation à « dementie » au moment où une
  affectation forcée est posée. Aucun effet d'argent (les suites relisent l'état et ne touchent alors rien), mais la
  présentation reste « dementie ». Cas étroit, à noter si l'affectation forcée doit primer.

### 6. OBSERVATION — interrupteurs éteints : tenu par construction, pas par un test

- Une présentation n'est « non retenue » que si la ligne `appelContactId` porte `non_retenue`. Seule la clôture d'un
  examen (derrière `equipe.console_appels`) écrit cette valeur sur une telle ligne ; les lignes tardives de
  `appel-gestes.ts` (l. 472, 616) ne deviennent jamais `appelContactId`. L'étape quotidienne et les relectures de
  naissance n'ont donc aucun effet sur les commissions existantes tant que l'examen est éteint. Aucun test ne le dit en
  une ligne : en ajouter un (passage complet sur une base avec examen jamais ouvert, commissions inchangées) serait
  utile.

## Réponses aux points demandés

1. **Versée jamais modifiée ; facturée non versée = retenue ; non facturée = annulée ; parrain compris** : tenu.
   `appel-non-retenu.ts:99-131` : annulation conditionnelle (`autofactureNumero: null` et statut vivant), retenue par
   `retenir` (écriture conditionnelle `statut: due`, `verseeAt: null`, sous le verrou de série), versée laissée intacte
   avec une alerte à clé stable. La part du parrain porte le même `presentationId` (`base`, `passage-quotidien.ts:2058`)
   et suit la même règle (test l. 637, rougit si on l'ignore).
2. **Courses et verrous** : tenu pour clôture/naissance (verrou SIREN, puis `FOR SHARE` des demandes, puis relecture :
   en Read Committed chaque requête relit après l'attente, donc la décision commitée est vue), clôture/autofacturation
   et clôture/versement (verrou de série puis demandes, relecture, filtre dans l'écriture), ouverture/naissance. Ordre
   sans croisement : la clôture ne prend que le verrou de la demande (puis l'écriture de la présentation, compatible
   avec le verrou de clé posé par l'insertion d'une commission) ; naissance et facturation prennent leur verrou
   consultatif puis les demandes ; aucun chemin relu ne prend la demande puis le SIREN ou la série. Les suites hors
   transaction sont sûres parce que chaque écriture est conditionnelle à l'état lu.
3. **Idempotence et rejeu** : tenu. Étape `appels-non-retenus` placée avant `autofacturation`, erreurs isolées par
   présentation, alerte à clé stable ; un rejeu ×3 ne crée qu'un avoir (test l. 654).
4. **Hors périmètre jamais touché** (sans `appel_v4`, affectation forcée, `recueAt` ≠ `declareAt`) : tenu, même règle
   côté clôture (`presentationNeeDeLAppel`) et côté suites (`etatExamenPresentations`) ; test l. 583, rougit si la
   garde de l'affectation forcée est retirée. Réserve : constat 5.
5. **Libellé neutre à la régénération, traces et alertes sans motif** : le PDF garde le libellé neutre (test l. 734),
   traces et alertes ne portent que des identifiants et des codes. Mais l'e-mail de régénération (constat 1), la
   re-déduction (constat 2) et la trace de libération (constat 3) ne tiennent pas ce point.
6. **Interrupteurs éteints** : tenu par construction (constat 6).
7. **Preuve sur Postgres réel** : 27 tests réels, courses jouées à deux connexions. Trous : constats 1 et 4.

## Contrôles réellement joués

Bac à sable : Postgres 16 local (base jetable), `pnpm install --frozen-lockfile`, `pnpm prisma generate`,
`pnpm prisma migrate deploy` (toutes les migrations appliquées).

| Contrôle                                                                                                    | Résultat                                                    |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `vitest run --config vitest.integration.config.ts tests/integration/apporteurs/suites-examen-appel.spec.ts` | 27/27 verts                                                 |
| Sans `verrouillerDemandes` à la naissance                                                                   | 2 rouges (courses ouverture/naissance et naissance/clôture) |
| Sans relecture sous verrou, chemin contrôlé (l. 2146)                                                       | **27 verts** (constat 4)                                    |
| Annulation sans la condition `autofactureNumero: null`                                                      | 1 rouge (« facturée entre la lecture et l'écriture »)       |
| Clôture sans la garde de l'affectation forcée                                                               | 1 rouge (périmètre)                                         |
| Régénération sans le libellé neutre                                                                         | 1 rouge (libellé)                                           |
| Suites qui ignorent la part du parrain                                                                      | 1 rouge (parrain)                                           |
| Part du parrain écrite hors verrou                                                                          | **27 verts** (constat 4)                                    |
| Clôture sans passage à « dementie »                                                                         | 3 rouges                                                    |
| `vitest run` des 8 tests unitaires touchés + `src/server/equipe/demandes`                                   | 52 fichiers, 990 verts, 22 ignorés                          |
| `vitest related --run` sur `appel-non-retenu.ts`, `manquement.ts`, `examen-appel.ts`, `appel-equipe.ts`     | 78 fichiers, 1224 verts                                     |
| `tsc --noEmit -p .`                                                                                         | 0 erreur                                                    |
| `eslint` et `prettier --check` des 14 fichiers                                                              | propres                                                     |

Chaque mutation a été annulée par `git checkout` avant la suivante. Non joué : la suite `tests/unit/ci` en entier,
l'E2E et le build.
