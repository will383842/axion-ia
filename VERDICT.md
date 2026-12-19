À CORRIGER

# Verdict Sonnet · PR #4088 « Contrôles de cohérence des demandes »

**Tête relue : `3afdaff1d0`** (relecteur Sonnet, angle exactitude et régressions). Base `origin/main` au moment de la relecture : aucun conflit (`git merge-tree` propre, 6 commits de retard sans recouvrement).

## Contrôles lancés sur la tête

| Contrôle                                                      | Résultat                     |
| ------------------------------------------------------------- | ---------------------------- |
| `tsc --noEmit` (13 Go)                                        | OK (code 0)                  |
| ESLint, 4 fichiers touchés                                    | OK                           |
| Vitest, 2 fichiers de la PR                                   | 14 / 14 verts                |
| `vitest related` (presentations.ts, recoupement-apporteur.ts) | 82 fichiers, 930 tests verts |

## Constats

### 1. [BLOQUANT] La description décrit un code qui n'est pas celui de la tête

La tête `3afdaff1d0` est un **commit de retour** (`Revert "feat(apporteurs): refus avant creation si meme entreprise que l'apporteur"`), qui annule `cc8cd1a6fc`. Le contenu est celui de `ec2d31179a`. Le commentaire de la PR le dit, mais **le corps de la PR n'a pas été corrigé** et affirme l'inverse :

- « même SIREN → code `certain` » : faux, `recoupement-apporteur.ts:55` pousse `meme-siren` dans `aExaminer`.
- « le contrôle du SIREN se fait avant toute création, refus, même message neutre » : faux, aucun refus ; `creerPresentation` appelle `signalerMemeSiren` **après** la création (`presentations.ts`, bloc `await signalerMemeSiren(...)`).
- « `signalerMemeSiren` (appelé après création) est supprimé » : faux, la fonction existe (`presentations.ts:303`) et est appelée.
- « `refus-meme-entreprise.spec.ts` (nouveau) », « mutations vérifiées : 3 des 5 tests rougissent », « 168 tests » : le fichier n'existe pas sur la tête (`git diff --name-status` : 4 fichiers seulement). Les chiffres ne correspondent à rien de relisible.
- Le paragraphe « Points à noter » (chemins non couverts) n'a plus d'objet tel quel.
  Conséquence : un relecteur ou Will qui fusionne sur la foi du corps croit livrer un refus ; il livre un simple signal. À réécrire pour dire : même SIREN = signal Sentry par code, déclaration acceptée, le refus fera l'objet d'une PR à part avec le test d'isolation adapté.

### 2. [RÉSERVE, test muet prouvé par mutation] L'appel du signal depuis `creerPresentation` n'est testé par rien

Mutation : suppression des 4 lignes `await signalerMemeSiren(apporteur, siren, {...})` dans `creerPresentation`, puis exécution des 11 fichiers de test qui mentionnent `creerPresentation` : **197 tests verts, aucun rouge**. Les tests de `coherence-demande.spec.ts` appellent `signalerMemeSiren` directement ; rien ne prouve qu'une vraie déclaration émet le signal, ni que la sélection `siren: true` de l'apporteur est bien lue. Un test qui passe par `creerPresentation` (apporteur et SIRET de même SIREN, `signalerErreurReseau` espionné) manque. (Mutation remise : worktree propre.)

### 3. [NOTE] Signal envoyé comme erreur Sentry

`signalerErreurReseau` → `captureWorkerError` : chaque déclaration de même SIREN crée un événement d'erreur Sentry (`new Error("meme-siren")`). C'est un signal métier fréquent potentiellement (franchisés, groupes) ; il alimentera le bruit d'erreurs. À assumer ou à passer en message d'avertissement.

### 4. [OK] Ce qui est exact

- `estCoordonneeDeLApporteur` garde la même sémantique qu'avant (empreinte e-mail, téléphone normalisé, vide jamais égal) : tests de non-régression verts, appelant unique (`presentations.ts:434`).
- Aucune donnée personnelle dans le signal (test `not.toContain("111111111")`).
- Colonne `siren` de l'apporteur : `Char(9)`, comparaison à `siret.slice(0,9)` cohérente.
- Textes visibles : le message de refus e-mail/téléphone est inchangé.

## Recommandation

Corriger le corps de la PR (point 1) et ajouter le test d'intégration par `creerPresentation` (point 2). Le code lui-même est sain.
