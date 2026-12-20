# Correction PR n° 4220 (2FA, codes de secours) — suite de l'audit

**FAIT — tête `65ec6b61c8a14eb13038608a013692ba642c3e9a`** (branche `claude/2fa-codes-secours`, poussée sans force).

## Points levés

1. **Tests rouges** : secret d'essai défini (`vi.stubEnv`) dans `activation-2fa-ecran.spec.ts` et `secret-2fa-chiffre-au-repos.spec.ts`. Aucun workflow touché.
2. **Secret serveur** : écrit dans l'en-tête de `src/lib/auth-codes-secours.ts` et dans `docs/runbooks/R33-disaster-recovery-cold-start.md` (changer ce secret invalide les codes ; chaque administrateur les régénère ; téléphone perdu : réinitialisation par un autre super_admin ou script de secours).
3. **Anti-rejeu TOTP** : la réservation est déplacée dans `src/lib/auth-anti-rejeu-totp.ts`, utilisée par `src/auth.ts` et par `codeAccepte` (changer de téléphone, régénérer). Test `anti-rejeu-totp-actions.spec.ts`.
4. **Régénération** : écriture conditionnelle sur l'état du compte (actif, 2FA active, même secret) en tête de transaction ; zéro ligne : aucun code écrit. Test dans le même fichier.
5. **`empreintesEgales`** : retirée, avec son test.

Rien d'activé, rien d'imposé, aucune migration, file, dépendance ni workflow.

## Joué (résultats réels, SANS `AUTH_SECRET` dans l'environnement)

- `tsc --noEmit` : 0 erreur. ESLint et Prettier sur les fichiers touchés : propres.
- Vitest : `src/features/admin-auth`, `src/lib/__tests__/auth*`, `tests/unit/ci` en entier, `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 260 fichiers réussis, 1 ignoré ; 2 356 tests réussis, 11 ignorés, 0 échec.
- Contre-épreuves : réservation retirée de `codeAccepte` : 2 tests rougissent ; condition d'état retirée de la régénération : 1 test rougit. Les deux remises en place.
- Non joué : `next build`, bundle, Playwright, intégration sur base.
