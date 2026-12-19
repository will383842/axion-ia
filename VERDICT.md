# Relecture PR #4184 (finitions de l'examen d'appel)

- Tête relue : `733eec861ecae87a4cbf6673d644c94b07569665` (base `claude/examen-appel-suites`), delta `736f4ac9...733eec86` seulement.
- Verdict : **À CORRIGER** (deux points de gravité moyenne, le reste est bon).
- Tests lancés : aucun. Le bac à sable n'a pas `node_modules` ; je n'ai pas lancé `pnpm install`, ni tsc, ni vitest. Tout ce qui suit vient de la lecture du code et d'un `git merge-tree`.

## Constats

### 1. Moyenne — « rejouée au passage quotidien » est faux pour l'ouverture
`src/server/equipe/demandes/examen-appel.ts:175` : le message d'alerte promet que la suite sera rejouée au passage quotidien, et le même `alerterEchec` sert à l'ouverture (l. 458-468) comme à la clôture.
- Scénario : l'ouverture d'un examen échoue en suite. Le passage quotidien (`rejouerAppelsNonRetenus`, `appel-non-retenu.ts:~193`) ne rejoue que les présentations déjà non retenues ayant une commission vivante. Une présentation en examen n'en fait pas partie, donc rien n'est rejoué.
- Pour la clôture « ne pas retenir », la reprise est vraie, mais seulement s'il reste une commission non facturée ou facturée. Si l'échec a eu lieu après que les lignes ont changé d'état, il n'y a rien à rejouer.
- Correctif : deux textes. Pour l'ouverture : « à vérifier à la main dans la console ». Pour la clôture : le texte actuel.

### 2. Moyenne — le chemin d'échec de l'ouverture est mort en production
`appel-non-retenu.ts:163` : `alerterSiDejaVerse` est documentée « ne lève jamais » ; elle attrape tout et rend `false`. `suite()` ne passe donc jamais dans son `catch` pour l'ouverture, et `suiteEchouee` ne vaut jamais vrai. Le test « ouverture : la suite échoue » (`examen-appel.spec.ts`) ne passe que parce qu'il injecte une suite qui lève, ce qu'elle ne fait jamais en vrai.
- Scénario : l'alerte « déjà versée » n'est pas envoyée (panne de lecture, de file). L'écran dit « Examen ouvert. », personne n'est prévenu. L'alerte est perdue, et c'est ce que cette PR voulait éviter.
- Correctif : soit `alerterSiDejaVerse` rend un état (`envoyee` / `rien` / `erreur`) que `suite()` traite comme un échec, soit on retire la branche morte et son test. Ajouter un test qui rougit si on le retire.

### 3. Faible — « l'équipe est prévenue » n'est pas prouvé
`examen-appel.ts:395` : le message dit « une commission déjà versée est laissée telle quelle, l'équipe est prévenue » dès que `dejaVersees > 0`. Or `alerteInterne` peut rendre `false` (déjà envoyée, ou mise en file en panne) et `appliquerAppelNonRetenu` jette ce résultat (`appel-non-retenu.ts:~143`).
- Scénario : la mise en file échoue. L'écran affirme une alerte qui n'est pas partie.
- Correctif : ajouter `alerte: boolean` au bilan, ou écrire « à examiner dans Apporteurs › Commissions » sans affirmer l'envoi.

### 4. Faible — la clé partagée supprime la 2e alerte, mais pas à tort
`appel-non-retenu.ts:~106` et `:~173` : les deux portes partagent `appel-deja-verse-<presentationId>`, et `dejaEnvoye` compte tout e-mail non `failed` pour cette clé. Une alerte à l'ouverture empêche donc celle de la clôture. C'est voulu (une seule alerte par présentation) et l'équipe a déjà été prévenue. Mais le texte d'ouverture dit « Rien n'a été modifié » ; après un « ne pas retenir » la situation a changé et plus personne n'est prévenu.
- Décision à confirmer par Will. Si la 2e alerte compte, garder une clé par étape.
- Aucune alerte utile n'est perdue dans le cas « ouverture sans commission versée puis clôture » : la clé n'est pas consommée.

### 5. Bon
- Échec de la suite : l'examen reste écrit, `console.error` ne porte que le code (tronqué à 40), l'alerte ne porte que le code et l'identifiant, le test vérifie l'absence d'adresse. Une panne de l'alerte est avalée sans masquer `suiteEchouee`.
- Exports retirés : recherche de chaque nom (`ETATS_VIVANTS`, `ACTION_*`, `CODE_ALERTE_*`, `BilanNonRetenu`, `MESSAGES_EXAMEN`, schémas, `DECISIONS`, `CONTROLE_*`) dans `src/` et `tests/` : aucun usage extérieur. `tsc` à relancer pour confirmer.
- Messages exacts : `applique:false` ou aucun compteur donne « Aucune commission n'a été modifiée », sinon un fragment par compteur. Sans présentation liée, le message le dit.
- Tests unitaires de messages : bons. Pour la clé unique, un test d'intégration existe (`suites-examen-appel.spec.ts`, filtre `toHaveLength(1)` sur le même jobId). Il rougit si on remet deux clés ; je n'ai pas lancé l'essai « retirer la garde ».

## Fusion avec 3e9ed9aa (base)

`git merge-tree` : un seul conflit de texte, dans `src/server/equipe/demandes/examen-appel.ts` (le message de clôture). `FormulaireExamen.tsx` et les deux fichiers de tests fusionnent sans conflit, mais mal :

1. **`FormulaireExamen.tsx`** : la fusion automatique garde DEUX `<p id="examen-effet-non-retenu">` (un identifiant en double, invalide pour `aria-describedby`) et deux `aria-describedby` au même endroit.
   - À garder : le paragraphe de la PR #4184, placé avant le motif sous `ouvert &&`, avec une seule ligne `aria-describedby` sur le bouton.
   - À supprimer : le paragraphe de 3e9ed9aa placé après le bouton.
   - À garder aussi : la fin « Une commission déjà versée n'est pas modifiée. » de 3e9ed9aa, utile avant l'envoi.
2. **`examen-appel.ts`** : garder une seule logique, celle de `messageNonRetenu(presentationNonRetenue, issue)` (#4184). Supprimer la branche « La présentation liée est démentie. » de 3e9ed9aa : elle dit « démentie » sans regarder ce qui s'est passé sur la commission.
3. **Tests à adapter** :
   - `tests/integration/apporteurs/suites-examen-appel.spec.ts` (~l. 613-620) : l'attente de 3e9ed9aa `"Appel non retenu. La présentation liée est démentie."` rougira. La remplacer par `"Appel non retenu. La présentation liée à cet appel est terminée. Aucune commission n'a été modifiée."` (ou la variante avec la commission selon la semence).
   - `FormulaireExamen.spec.tsx` : deux tests (un par côté) cherchent la même phrase. Garder un seul ; `getByText` lève s'il trouve deux paragraphes. Faire en sorte que l'assertion couvre à la fois « présentation liée », « versée » et l'identifiant relié au bouton.
4. Relancer ensuite `tests/unit/ci` en entier, tsc, prettier, eslint.
