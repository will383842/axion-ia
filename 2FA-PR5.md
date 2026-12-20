# 2FA administrateurs · PR 5 : codes de secours et changement d'appareil

Branche neuve `claude/2fa-codes-secours`, partie de `origin/claude/2fa-codes-secours-table` (PR 4, créée en même temps par une autre session : si elle n'existe pas encore, attends-la en relisant `git fetch` toutes les 2 minutes, 30 minutes au plus ; ensuite pars de main et ajoute toi-même le modèle Prisma décrit plus bas, sans dossier de migration). Ne modifie jamais le schéma ni les migrations de la PR 4. PR en BROUILLON vers `main`, titre « Console : codes de secours », description « Ajoute les codes de secours et le changement d'appareil. » (rien de plus : dépôt public).

La 2FA n'est rendue obligatoire pour personne : rien ne change pour un compte qui ne l'a pas activée.

Fichiers : `auth.ts`, `auth.config.ts` (callback `session` seulement), `src/lib/auth-jeton-admin.ts`, `src/lib/schemas/auth.ts`, nouveau `src/lib/auth-codes-secours.ts`, les actions de `admin-auth`, `LoginForm.tsx`, les écrans `2fa/setup`, `reset2FACrossUserAction`, le script `src/server/auth/cli/secours-2fa.ts`. (Table : `admin_codes_secours`, modèle `AdminCodeSecours` : id, adminUserId, codeHash, createdAt, usedAt, unique adminUserId+codeHash.)
- 10 codes générés avec 80 bits d'aléa chacun, affichés UNE fois après l'activation (copier, télécharger), jamais stockés en clair : SHA-256 de `id du compte + code`, sans clé serveur.
- Usage unique : `updateMany` avec `usedAt: null` dans la condition, qui doit toucher exactement une ligne, dans la transaction de connexion, après la vérification du mot de passe.
- La connexion par code TOTP ne lit JAMAIS cette table (le site doit fonctionner même si la migration a échoué).
- Champ de formulaire `codeSecours` séparé de `totp`, normalisé comme lui (Auth.js transforme `undefined` en texte).
- Anti-rejeu du code TOTP : Redis `SET NX EX 120` sur compte + empreinte du code, dans `authorize` seulement.
- L'action de désactivation devient « Changer de téléphone » : mot de passe + code TOTP ou de secours, remise à zéro, déconnexion. Ajoute « Régénérer mes codes ». Toute réinitialisation (par un autre super_admin ou par le script) efface aussi les codes.
- L'adresse IP utilisée pour les limites est lue dans les en-têtes de la requête, pas dans le formulaire.
- Textes en français simple, sans jargon. Accessibilité : focus, `aria-live` sur les messages.
Tests qui doivent ROUGIR si la protection saute (écris-les d'abord) : même code de secours utilisé deux fois, y compris en parallèle (vraie base) ; même code TOTP deux fois ; callback `credentials` appelé directement ; table absente et TOTP valide = connexion réussie.

Puis : types, ESLint, Prettier des fichiers changés, tests unitaires des dossiers touchés, `tests/unit/ci`, tests d'intégration de l'authentification, par petits lots. Poids de la console : plafond jamais relevé.

Rendu : `VERDICT.md` sur la branche `verdict/2fa-pr5` (neuve, partie de `origin/main`, ce seul fichier) : première ligne BON / BON AVEC RÉSERVES / À CORRIGER, numéro de PR et tête ; ce qui a été joué et les résultats ; ce qui ne l'a pas été.
