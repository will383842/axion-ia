À CORRIGER

# PR #4088 — Contrôles de cohérence des demandes (relecture Opus, argent et données)

- Tête relue : `3afdaff1d0f1cf23d48760382db09779e1143e96` (base `701d84751e`), relue le 2026-12-19.
- Commits : `ec2d31179a` (contrôles de cohérence), `cc8cd1a6fc` (refus avant création pour même SIREN), `3afdaff1d0` (**revert** de `cc8cd1a6fc`).
- Aucune PR modifiée par cette relecture.

## Ce que fait la tête, en une phrase

À la tête, **une entreprise de même SIREN que l'apporteur n'est PAS refusée** : la déclaration est créée, puis un signal interne `coherence meme-siren` est émis (`signalerMemeSiren`, après `enregistrerConstat`). Le refus neutre avant création demandé n'existe que dans `cc8cd1a6fc`, annulé par le commit de tête.

## Constats

### 1. [BLOQUANT] La description de la PR décrit un comportement absent de la tête
- Preuve : `git show 3afdaff1d0` = « Revert … refus avant creation si meme entreprise » ; `recoupement-apporteur.ts` à la tête range `meme-siren` dans `aExaminer`, jamais dans `certain` ; `creerPresentation` n'appelle aucun contrôle SIREN avant la transaction ; `refus-meme-entreprise.spec.ts` n'existe pas à la tête. Le corps de la PR annonce pourtant « déclaration refusée, rien n'est écrit en base, aucun e-mail » et « `signalerMemeSiren` est supprimé ».
- Scénario : un apporteur déclare un établissement de sa propre entreprise (même SIREN, autre SIRET). À la tête, la présentation est écrite, le constat registre est enregistré, la suite (lien de réservation, file) se déroule ; seule une trace interne part. Quiconque fusionne sur la foi de la description croit le refus en place.
- Le commentaire de la PR (00:15 UTC) explique le revert : le plan veut un simple signal, et `cc8cd1a6fc` faisait rougir « Isolation entre apporteurs » (Gate D). Vérifié : la fixture `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts` donne à l'apporteur `siren: SIREN_ESSAI` et présente `SIRET_ESSAI` dérivé du même SIREN (l. 324, 394) — le rouge venait de la fixture, pas d'un faux refus en production.
- À faire (au choix de Will, pas de cette relecture) : soit mettre la description en accord avec la tête (signal seul), soit rétablir le refus dans une PR à part avec la fixture d'isolation adaptée.

### 2. [RÉSERVE] Critères de la commande, lus à la tête
| Critère | Tête `3afdaff1` | Version retirée `cc8cd1a6` |
|---|---|---|
| Aucune écriture avant refus | **Non applicable : aucun refus**, la présentation est écrite | Oui : refus après lecture fiche/avenant, avant registre et transaction (test « refus avant toute écriture, registre non lu ») |
| Message neutre identique | Non applicable | Oui : `MESSAGE_COORDONNEES_APPORTEUR` et `refus: "coordonnees_apporteur"`, identiques au refus e-mail/téléphone |
| Valeurs vides jamais égales | Oui (`memeValeur` : `!!a && !!b`) | Oui, et SIREN < 9 chiffres → vide |
| Trace par code seul | Code + `apporteurId` + `presentationId` (identifiants techniques, aucun numéro ni donnée de personne) | Code seul (`coherence meme-siren`) |
| Pas de faux refus | Oui (aucun refus SIREN ; refus e-mail/téléphone équivalent à la base) | Oui sur les tests ; apporteur sans SIREN et autre SIREN non bloqués |

### 3. [OK] Refactor du refus e-mail / téléphone sans changement de comportement
- `estCoordonneeDeLApporteur` passe par `recouperApporteur` ; comparaison d'empreinte e-mail et de téléphone normalisé identique à la base. Tests « 06 / +33 » et « majuscules / espaces » verts.

### 4. [NOTE] Chemins non couverts
- `affectation-forcee.ts` et `garde-clic.ts` créent des présentations sans passer par `creerPresentation` : aucun contrôle SIREN n'y existe (ni signal ni refus). Signalé par la PR elle-même ; à décider à part.

## Tests et mutations (valeurs fictives)
- Tête : `vitest run src/features/apporteurs-reseau src/server/equipe/demandes/...` → 526 fichiers, 6 744 tests verts.
- Mutations à la tête (puis remises, `git status` propre) :
  - valeurs vides égales (`a === b`) → 6 tests rouges ;
  - numéro SIREN injecté dans la trace → 1 rouge (« sans donnée personnelle ») ;
  - téléphone non normalisé → 2 rouges ;
  - **appel `signalerMemeSiren` retiré de `creerPresentation` → 0 rouge** : le branchement du signal dans le flux de création n'est couvert par aucun test.
- Version `cc8cd1a6` (contrôle de la version retirée) : 22 tests verts ; appel du contrôle neutralisé → 3 rouges ; SIREN court accepté comme égal → 1 rouge ; message distinct (« même SIREN ») → 1 rouge.
- CI de la tête : Gate A per-commit et Gate D verts ; PR en brouillon (verdicts rouges par construction).

## Verdict
**À CORRIGER** : la tête ne fait pas ce que la description et la commande annoncent (refus neutre avant création). Le code présent (signal après création) est propre, mais sa mise en place dans `creerPresentation` n'est pas testée. Aucune fusion, aucun passage en « prête ».
