# Relecture #4149 (delta) : examen d'un appel déclaré, console

**Verdict : BON.** Les trois réserves du verdict précédent (R1, R2, R3) et les trois détails sont levés. Un point à noter (une valeur de `controle` supposée), sans conséquence aujourd'hui.

- Tête relue : `fda2934683` (branche `claude/console-examen-appel`). Commit relu : `fda29346` (9 fichiers, +197 −14), au-dessus de `8f2e526a` (tête du verdict `verdict/4149`).
- Aucune correction faite dans la PR. Aucune action refusée pendant la relecture.

## 1. Points du verdict précédent

| Point | Résultat | Où |
| --- | --- | --- |
| **R1** Une correction pouvait défaire une décision « non retenu » | **Levé.** `corrigerLigne` refuse toute ligne dont `controle` n'est pas `coherent` ou dont `controle_at` est posé, avec le code `examen_clos` (« Cet appel a été examiné : il ne se corrige plus. »). Cela couvre une ligne `non_retenue` et une ligne maintenue après examen (elle revient à `coherent`, mais `controle_at` est rempli). `controleAt` ajouté au `select`. Le refus `ligne_non_corrigeable` (ligne de l'apporteur) passe avant, donc une ligne de l'apporteur ne se corrige pas depuis la console. | `appel-equipe.ts:45,64,157,554-564` |
| **R2** Le verrou `FOR UPDATE` n'était vérifié par aucun test | **Levé.** Deux tests unitaires : le `FOR UPDATE` sur la demande est la première requête SQL à l'ouverture, et le même verrou part en premier à la clôture. Mutation rejouée : voir plus bas. | `__tests__/examen-appel.spec.ts:197,212` |
| **R3** Interrupteur non branché | **Levé.** `interrupteur: () => interrupteurEquipeActif(CLES_EQUIPE.consoleAppels)` ; relu à chaque geste (`await d.interrupteur()` dans la fonction du geste, aucune mise en cache) ; illisible = éteint. Deux tests de l'action : clé lue et éteinte → refus sans transaction ; allumée → le geste va jusqu'à la transaction. | `actions/equipe/examen-appel.ts:27`, `examen-appel.ts:181-186`, `__tests__/examen-appel-action.spec.ts:45,58` |
| Détail : bornes du motif en dur | **Levé.** `MOTIF_EXAMEN_MIN` et `MOTIF_EXAMEN_MAX` vivent dans `examen-appel-delai.ts` (module pur) ; le formulaire pose `maxLength` et `minLength` ; l'étiquette dit « (15 caractères au moins) » à partir de la constante. | `examen-appel-delai.ts:6-8`, `FormulaireExamen.tsx` |
| Détail : blancs répétés | **Levé.** Le motif est compté après réduction des blancs (`replace(/\s+/g, " ")`) : deux lettres et treize espaces sont refusées. | `examen-appel.ts:160` |
| Détail : fond blanc du champ | **Levé.** `bg-[var(--color-bg)]` (ivoire de la charte). | `FormulaireExamen.tsx` |

## 2. Points demandés par la routine

- **Une ligne examinée n'est plus corrigeable : oui.** `non_retenue` et « maintenue après examen » sont refusées par `examen_clos` ; « en examen » (`doute`) l'est toujours par `examen_en_cours`. Testé en unitaire (`appel-equipe.spec.ts:645`, cas paramétré) et sur Postgres.
- **Ouverture sur `a_controler` et sur `coherent` non encore contrôlés : oui.** `CONTROLES_OUVRABLES = [coherent, a_controler]`, avec `controle_at` vide, dans la lecture ET dans la clause `where` de l'`updateMany` (donc la course est fermée aussi pour `a_controler`). Une ligne `coherent` déjà contrôlée, `doute` ou `non_retenue` donne `deja_clos` / `deja_ouvert`.
- **Interrupteur relu à chaque geste : oui** (voir R3). Le rôle `super_admin` et le statut `active` sont aussi relus en base à chaque geste avant l'interrupteur.

## 3. Point à noter

- **`a_controler` est une valeur supposée.** La colonne `controle` est un `VARCHAR(16) NOT NULL` sans valeur par défaut ni contrainte (`migration 20261218100000`), et aucun code de la branche n'écrit `a_controler` (seul `coherent` est écrit, `appel-equipe.ts:300`). Le commentaire « un appel noté par l'apporteur naît « a_controler » » est donc une convention qui attend l'écrivain de l'apporteur. Sans conséquence aujourd'hui, mais **l'écrivain devra écrire exactement cette valeur** (ou on posera une contrainte `CHECK` en même temps que lui). *Correctif proposé :* un test de contrat qui importe la constante à l'endroit où l'écrivain l'utilise, quand il arrive.
- **Message trompeur possible, rare.** Une ligne de la société dont `controle` serait autre chose que `coherent` (valeur future) recevrait « Cet appel a été examiné », même sans examen. Aucune ligne de la société n'a d'autre valeur aujourd'hui.

## 4. Ce qui a été joué (worktree à la tête `fda2934683`, `prisma generate` fait, `NODE_OPTIONS=--max-old-space-size=13000`)

- `pnpm vitest run src/server/equipe/demandes src/server/actions/equipe src/components/admin/collaborateurs` : **74 fichiers, 1 079 tests verts** (1 `todo`).
- Sur un **Postgres 16 local jetable** : `tests/integration/equipe/examen-appel-simultane.spec.ts` (5) et `appel-equipe-simultane.spec.ts` (5) : **10/10 verts**.
- **Mutations**, toutes rétablies après coup (les unitaires visés : `examen-appel.spec.ts`, `appel-equipe.spec.ts`, action) :
  - M2 : `FOR UPDATE` retiré → **2 tests unitaires rouges** (c'était la mutation qui survivait au verdict précédent : **tuée**) ;
  - garde `examen_clos` retirée de `corrigerLigne` → **2 tests unitaires rouges** (les tests Postgres ne la voient pas, ils ne jouent pas la correction) ;
  - `a_controler` retiré des lignes ouvrables → **2 unitaires rouges + 1 test Postgres rouge**.
- `tsc --noEmit` sur la fusion d'essai avec #4147 : voir le verdict `verdict/4147-delta`. Pas rejoué seul sur cette tête.

**Non joué :** ESLint, Prettier, build, Playwright, `tests/integration/equipe/garde-clic-controles.spec.ts` (demande un schéma complet de la base du dépôt, non monté ici). La CI fait foi.
