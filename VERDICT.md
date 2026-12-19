# Verdict #4149 : BON AVEC RÉSERVES

- **Tête relue :** `8f2e526a92049d82428b9e78f0a9dcc9c18114d4` (`claude/console-examen-appel`)
- **Base :** `claude/console-noter-appel` @ `b54421fcff`. Relu : ce que la PR ajoute à sa base, soit un commit et 9 fichiers.
- **Relecture du 2026-12-19.** Rien n'a été corrigé dans la PR.

Aucun bloquant. Le code est juste sur tous les points demandés. Une réserve est à lever **avant le branchement** : une correction d'appel peut aujourd'hui défaire une décision « non retenu » (R1). La seconde porte sur la couverture de test du verrou (R2).

## Points demandés

| Point | Résultat | Où |
| --- | --- | --- |
| Réservé au super administrateur, rôle relu côté serveur | ✅ Le rôle de la session est contrôlé, puis le rôle **et** le statut sont relus en base (`super_admin` + `active`). Une base illisible vaut un refus. | `src/server/equipe/demandes/examen-appel.ts:164-176` |
| Interrupteur relu | ✅ Il est relu à chaque geste ; illisible = éteint (`:177-183`). Éteint par défaut : l'action ne passe aucun interrupteur (`src/server/actions/equipe/examen-appel.ts:25`), donc tout geste est refusé tant que rien n'est branché (voir R3). | `examen-appel.ts:112`, `:177-183` |
| Motif d'au moins 15 caractères | ✅ Après retrait des blancs aux extrémités et passage des fins de ligne CRLF en LF ; 220 au plus. | `examen-appel.ts:31`, `:153-161` |
| Ouverture et clôture sous verrou, sans double examen ni course | ✅ Transaction Serializable relancée sur conflit. `SELECT … FOR UPDATE` sur la demande en première requête, ligne relue sous le verrou, `updateMany` conditionnel avec `count === 1`. Testé sur **un vrai Postgres 16** : deux ouvertures ou deux clôtures simultanées produisent un seul effet. | `examen-appel.ts:187-195`, `:270-289`, `:322-348` |
| Transitions limitées à `doute` puis `coherent` ou `non_retenue` | ✅ L'ouverture n'accepte que `coherent` avec `controle_at` vide. La clôture n'accepte que `doute`. Un examen « maintenu » (`coherent` avec une date) ne se rouvre pas. | `examen-appel.ts:275-277`, `:327-331`, `:316` |
| Aucune décision automatique, aucun compteur par apporteur | ✅ Le code ne contient ni `count`, ni `groupBy`, ni tâche planifiée. `examen-appel-delai.ts` se contente d'afficher la date limite et ne décide rien. | `examen-appel-delai.ts:20-35` |
| Motif chiffré, jamais tracé en clair | ✅ L'écriture passe par `preparerParoleAppel`, qui chiffre et lève une erreur s'il n'y a pas de clé. La trace `TeamMemberEvent` ne contient que des dates, des identifiants et des codes. Le journal technique ne contient que le code d'erreur (40 caractères au plus). | `examen-appel.ts:284`, `:340-343`, `:229-231`, `:243-244` |
| Accord avec `CONTROLE_EN_EXAMEN` | ✅ `appel-equipe.ts:33` vaut désormais `"doute"`. `examen-appel.ts` l'importe et le ré-exporte au lieu de le recopier, et `appel-equipe.spec.ts` vérifie la valeur. Aucune donnée existante ne porte l'ancienne valeur `"en_examen"` : rien ne l'écrivait dans la base de la PR. | `appel-equipe.ts:33`, `examen-appel.ts:25,28` |

## Réserves

**R1. Une correction peut défaire une décision « non retenu ». À corriger avant le branchement.**
`src/server/equipe/demandes/appel-equipe.ts:550` (`corrigerLigne`, fichier de base touché par cette PR). Seul `controle === "doute"` bloque une correction. Une ligne close en `non_retenue`, ou maintenue après examen, peut donc être corrigée par un simple `admin`. La nouvelle ligne naît `coherent` (`appel-equipe.ts:290`) et devient la ligne effective. La décision du super administrateur ne s'applique plus qu'à une ligne remplacée.
*Correctif :* dans `corrigerLigne`, refuser dès que `ancienne.controle !== CONTROLE_COHERENT || ancienne.controleAt !== null`, avec un code `examen_clos` (« Cet appel a été examiné : il ne se corrige plus. »). Ajouter `controleAt` au `select` de `:547`. Ajouter deux cas de test (ligne `non_retenue`, ligne maintenue après examen).

**R2. Le verrou `FOR UPDATE` n'est vérifié par aucun test.**
`examen-appel.ts:188`. La mutation M2, qui retire `FOR UPDATE`, **survit** aux 50 tests unitaires et aux 4 tests sur Postgres. Ces tests ne voient pas sa disparition parce que la transaction Serializable suffit, seule, aux cas testés. Or le verrou est ce qui ordonne l'examen face à `corrigerLigne`, qui verrouille la même demande sans être Serializable.
*Correctif :* un test unitaire qui vérifie que le premier appel de la transaction est `$queryRaw` et contient `FOR UPDATE`. Ou un test Postgres où `corrigerLigne` et `ouvrirExamen` partent ensemble sur la même ligne : l'un des deux doit être refusé (`examen_en_cours` ou `conflit`).

**R3. Le branchement de l'interrupteur reste à faire, et sa clé n'existe pas encore dans cette base.**
`src/server/actions/equipe/examen-appel.ts:25` : `depsExamenParDefaut` sans `interrupteur` donne `false` pour toujours. C'est voulu (« non branché »), mais la clé `equipe.console_appels` arrive avec #4114, qui n'est pas dans la base. Au branchement, passer `interrupteur: () => interrupteurEquipeActif(CLES_EQUIPE.consoleAppels)` et ajouter un test de l'action qui vérifie qu'elle lit bien cette clé.

## Détails

- `FormulaireExamen.tsx:72` : `maxLength={220}` est écrit en dur. *Correctif :* déplacer `MOTIF_EXAMEN_MIN` et `MOTIF_EXAMEN_MAX` dans `examen-appel-delai.ts` (module pur, déjà importé par le client). Les utiliser pour `maxLength` et `minLength`, ce qui donne au navigateur le contrôle des 15 caractères.
- `examen-appel.ts:157-158` : seuls les blancs aux extrémités sont retirés. Un motif de deux lettres séparées par treize espaces passe le contrôle. *Correctif :* compter `motif.replace(/\s+/g, " ")`.
- `FormulaireExamen.tsx:25` : `bg-white` sur le champ. La charte demande l'ivoire : prendre le jeton de fond de la charte.

## Tests réellement joués

- `tsc --noEmit` sur tout le dépôt (`NODE_OPTIONS=--max-old-space-size=13000`, `prisma generate` d'abord) : **0 erreur**.
- Vitest unitaire : `examen-appel.spec.ts` (50), `appel-equipe.spec.ts` (40), `FormulaireExamen.spec.tsx` (7), `FormulaireAppel.spec.tsx` (11) : **108/108 verts**.
- Vitest intégration sur un **Postgres 16 local jetable** (`APPEL_TEST_DATABASE_URL`) : `examen-appel-simultane.spec.ts` (4) et `appel-equipe-simultane.spec.ts` (5) : **9/9 verts**.
- Mutations sur `examen-appel.ts`, toutes rétablies après coup :

| Mutation | Unitaires | Postgres | Verdict |
| --- | --- | --- | --- |
| M1 : rôle et statut relus ignorés (`if (!u)`) | 4 rouges | 1 rouge | tuée |
| M2 : `FOR UPDATE` retiré | 0 rouge | 0 rouge | **survit** (R2) |
| M3 : motif ajouté aux détails de la trace | 1 rouge | 0 rouge | tuée |
| M4 : garde `controle`/`controleAt` retirée de l'`updateMany` d'ouverture | 1 rouge | 0 rouge | tuée |
| M5 : ouverture permise depuis une ligne close « maintenue » | 1 rouge | 1 rouge | tuée |

Non joué : ESLint, Prettier et le build (pas demandés ; la CI fait foi).
