# Audit sécurité — PR n° 4220 (2FA, codes de secours)

**À CORRIGER** — tête relue `f670a97c0337fa0abe388adbc7275453d6f3f1d3` (branche `claude/2fa-codes-secours`). Branche de la PR non modifiée.

Un seul point bloque la fusion : 4 tests unitaires rougissent depuis le dernier commit. La partie sécurité elle-même est saine. Deux réserves sont à lever avant activation.

## Bloque la fusion

1. **4 tests unitaires rouges sans `AUTH_SECRET`.**
   - Fichiers : `src/features/admin-auth/__tests__/activation-2fa-ecran.spec.ts` (2 tests) et `src/features/admin-auth/__tests__/secret-2fa-chiffre-au-repos.spec.ts` (2 tests, l. 165).
   - Scénario : depuis `f670a97c0`, l'empreinte exige le secret serveur. Ces tests confirment une activation sans définir ce secret. L'action rend donc « Activation impossible » au lieu de `ok: true`.
   - Vérifié : au commit précédent (`014f0a71e`), 23 tests sur 23 passent. À la tête, 4 échouent. Avec le secret défini, 23 sur 23 passent de nouveau.
   - La couverture (Gate A, 4 morceaux) ne définit pas ce secret : la CI rougira dès le passage en « prête ».
   - Correctif : définir un secret d'essai dans ces deux fichiers (`vi.stubEnv` ou `beforeEach`, comme `src/lib/__tests__/auth-codes-secours.spec.ts`). Ne pas toucher au workflow.

## Avant activation

2. **Changer le secret serveur rend tous les codes de secours inutilisables, et ce n'est écrit nulle part.**
   - Fichier : `src/lib/auth-codes-secours.ts` (en-tête et `cleEmpreinte`).
   - Ce choix se défend : c'est ce que fait déjà le dépôt pour les liens signés (ADR 0062 et 0063). Mais rien ne prévient l'équipe.
   - Le runbook `docs/runbooks/R33-disaster-recovery-cold-start.md` prescrit justement de changer ce secret lors d'une reprise après sinistre. C'est le moment où un administrateur risque le plus d'avoir besoin d'un code de secours.
   - Correctif : l'écrire dans l'en-tête du module et dans R33 (« après changement du secret : chaque administrateur régénère ses codes ; perte du téléphone : réinitialisation par un autre super_admin ou script de secours »).
3. **Pas d'anti-rejeu du code TOTP sur « Changer de téléphone » et « Régénérer mes codes ».**
   - Fichier : `src/features/admin-auth/actions.ts`, `codeAccepte`.
   - La connexion réserve chaque code TOTP accepté. Ces deux actions ne le font pas : un même code TOTP peut servir à la connexion puis à l'une de ces actions dans sa fenêtre de validité.
   - Risque faible : il faut déjà la session et le mot de passe.
   - Correctif : réutiliser la réservation de `auth.ts` (déplacée dans un module partagé) après la vérification réussie.

## Détail

4. **`regenererCodesSecoursAction` ne relit pas l'état du compte dans la transaction.**
   - Scénario : une réinitialisation par un super_admin a lieu au même moment. Des codes neufs sont alors écrits pour un compte dont la 2FA est éteinte.
   - Sans effet exploitable : la connexion n'accepte un code de secours que si la 2FA est active, et la prochaine activation invalide ces codes.
   - Correctif : ajouter dans la transaction une écriture conditionnelle sur l'état (comme pour le changement de téléphone).
5. **`empreintesEgales` n'est utilisée que par son test.**
   - La comparaison réelle se fait dans la base, par recherche exacte sur une empreinte à clé secrète. Ce n'est pas une faiblesse, mais la description « comparaison à temps constant ajoutée » donne une garantie que le code n'utilise pas.
   - Correctif : retirer la fonction, ou préciser qu'elle ne sert pas au contrôle.
6. **L'activation (`setup2FAConfirmAction`) garde une transaction au niveau d'isolation par défaut, sans relance.**
   - Correct grâce à l'écriture conditionnelle. La règle du dépôt pour les transactions sensibles reste Serializable avec relance.
7. **Les autres navigateurs ne sont pas déconnectés.** La déconnexion après « Changer de téléphone » ne vaut que pour le navigateur courant (déjà noté dans le verdict précédent).

## Points vérifiés, conformes

- **Génération** : aléa cryptographique (`randomBytes`), 10 codes de 80 bits, 16 caractères en base 32 (le découpage tombe juste, aucun biais), sans doublon. Affichage groupé par 4, saisie normalisée (casse, espaces, tirets) puis contrôlée par motif strict.
- **Empreinte** :
  - HMAC-SHA256, avec une clé dérivée par HKDF du secret serveur et une étiquette propre (séparation de domaine).
  - Le message est « identifiant du compte + séparateur + code » : la même valeur donne deux empreintes différentes sur deux comptes.
  - Le calcul est déterministe : l'index unique sert.
  - Sans secret, aucune empreinte : erreur, puis refus. Le secret n'est ni journalisé ni renvoyé, et la production l'exige déjà (`src/env.ts`).
- **Usage unique atomique** : une seule écriture conditionnelle (« non utilisé » dans la condition, exactement une ligne touchée), en première requête d'une transaction Serializable relancée, qui écrit aussi la connexion. Prouvé sur vraie base (voir plus bas).
- **Limitation des essais** :
  - La connexion par code de secours passe par les mêmes plafonds IP et compte que la connexion admin, comptés dans `authorize`, avant le mot de passe.
  - Le mot de passe est exigé avant tout code.
  - Changement de téléphone et régénération : plafond par compte, avant toute vérification.
- **Journalisation** :
  - Aucun code dans les journaux : motifs seulement (`invalid_backup_code`, `via: backup_code`).
  - Les erreurs de base ne rendent que leur code.
  - Le journal d'échec Zod ne rend plus que les noms de champs.
  - L'anti-rejeu TOTP ne stocke qu'une empreinte.
- **Adresse IP** : lue dans les en-têtes, plus dans le corps du formulaire.
- **Régénération et remise à zéro** : un seul jeu vivant (les anciens codes sont marqués utilisés, sans effacement de ligne). La réinitialisation par un super_admin et le script de secours invalident aussi les codes. S'ils échouent sur ce point, aucun risque : les codes ne servent que si la 2FA est active.
- **Affichage une seule fois** : les codes arrivent seulement dans la réponse de l'action, ne sont jamais relus en base, et la copie et le téléchargement se font dans le navigateur. Le bouton d'activation est désactivé une fois les codes affichés.
- **Accès** : les actions n'agissent que sur le compte de la session. La réinitialisation d'un autre compte reste réservée au super_admin (verrou existant).
- **Rien d'imposé, rien d'allumé** :
  - Le second facteur reste demandé seulement si l'administrateur l'a activé lui-même : aucune obligation par rôle.
  - Aucun interrupteur, aucune variable d'environnement nouvelle, aucune migration en plus de celle déjà fusionnée (#4217), aucune dépendance.
  - Un compte déjà protégé n'a pas de codes tant qu'il ne les régénère pas.
- **Code de secours et code du téléphone ensemble** : refusé par le schéma.

## Ce qui a été joué (résultats réels)

- `pnpm install --frozen-lockfile`, `pnpm prisma generate` : OK.
- `tsc --noEmit` (projet entier) : 0 erreur.
- ESLint et Prettier sur les fichiers `.ts`/`.tsx` ajoutés ou modifiés par la PR : propres.
- Vitest, joué en une fois :
  - les tests touchés par la PR et les dossiers `src/features/admin-auth`, `src/features/admin-users`, `src/server/auth` ;
  - `tests/unit/ci` en entier ;
  - `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts`.
  - Résultat : 270 fichiers, **4 tests en échec** (point 1), 2 478 réussis, 11 ignorés.
- Les deux fichiers en échec, rejoués :
  - avec un secret d'essai défini : 23 sur 23 réussis ;
  - au commit `014f0a71e` sans secret : 23 sur 23 réussis.
- Intégration sur vraie base (Postgres 16 local, toutes les migrations appliquées) : `tests/integration/auth` et `tests/integration/emails-manuels/regles-comptes-super-admin.spec.ts`, **18 sur 18 réussis**.
- Contre-épreuve : condition « non utilisé » retirée localement de la consommation d'un code, 2 tests d'intégration sur 5 rougissent ; fichier restauré, 5 sur 5 réussis. Rien poussé sur la branche de la PR.
- Non joué : `next build`, `bundle:check`, `bundle:apporteur`, parcours Playwright.
