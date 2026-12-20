# PR #4220 (2FA PR 5) : lever l'audit `verdict/audit-2fa-pr5` (tu es autorisé à pousser sur `claude/2fa-codes-secours`)

Lis `git show origin/verdict/audit-2fa-pr5:VERDICT.md`. Corrige les points 1 à 5 :
1. Tests rouges : secret d'essai défini dans les deux fichiers de test cités (comme `src/lib/__tests__/auth-codes-secours.spec.ts`), sans toucher aux workflows.
2. Documenter dans l'en-tête de `auth-codes-secours.ts` et dans `docs/runbooks/R33-disaster-recovery-cold-start.md` qu'un changement du secret serveur invalide les codes de secours, et la marche à suivre.
3. Anti-rejeu du code TOTP sur « Changer de téléphone » et « Régénérer mes codes » : réutiliser la réservation de la connexion (module partagé), test qui rougit sans.
4. Écriture conditionnelle sur l'état 2FA dans la transaction de régénération.
5. Retirer `empreintesEgales` (non utilisée) et son test, ou documenter qu'elle ne sert pas au contrôle.
Rien d'activé, rien d'imposé. Joue tsc, eslint, tous les tests de `src/features/admin-auth` et `src/lib/__tests__/auth*` SANS secret défini dans l'environnement (comme la CI). Verdict sur la branche neuve `verdict/corr-2fa-pr5-b` : `FAIT — tête X` + joué.
