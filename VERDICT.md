# Contrôle de la correction — PR n° 4220 (2FA, codes de secours)

**BON** — tête relue `65ec6b61c8a14eb13038608a013692ba642c3e9a` (branche `claude/2fa-codes-secours`). Diff relu : `f670a97c0..65ec6b61c`. Branche de la PR non modifiée.

## Les 5 points de l'audit

1. **Tests rouges sans secret** : levé. Secret d'essai posé par `vi.stubEnv` dans les deux fichiers ; aucun workflow touché. Joués sans `AUTH_SECRET` dans l'environnement : verts.
2. **Changement du secret serveur** : levé. Écrit dans l'en-tête de `src/lib/auth-codes-secours.ts` et dans R33, à l'étape de rotation des secrets, avec la marche à suivre.
3. **Anti-rejeu TOTP sur « Changer de téléphone » et « Régénérer mes codes »** : levé. `codeAccepte` réserve le code après une vérification réussie, par la même fonction que la connexion.
4. **Régénération sans relecture de l'état** : levé. Écriture conditionnelle (compte actif, 2FA active, même secret) dans la transaction, avant l'écriture des codes ; zéro ligne touchée = aucun code écrit.
5. **`empreintesEgales` inutilisée** : levé. Fonction et test retirés ; plus aucune référence dans le module (les homonymes ailleurs dans `src/` sont des fonctions locales distinctes). L'en-tête dit maintenant où se fait le contrôle.

## Connexion : comportement inchangé

`reserverCodeTotp` est déplacée telle quelle dans `src/lib/auth-anti-rejeu-totp.ts` : même corps, même préfixe de clé, même durée, même refus si Redis est muet, même module `redis`. `src/auth.ts` l'appelle au même endroit, avec les mêmes arguments et le même motif de journal. Aucune autre ligne de la connexion ne change.

## Réserves mineures (ne bloquent pas)

- `src/features/admin-auth/actions.ts:442` : la réservation se fait dans une transaction relancée. Si la transaction est relancée après un conflit de sérialisation, la seconde passe trouve le code déjà réservé et l'administrateur voit « Code incorrect ou déjà utilisé. ». Cas rare (une seule ligne de compte en jeu) ; il suffit d'attendre le code suivant. Pas de risque de sécurité.
- Même fichier : un code TOTP réservé puis refusé par l'écriture conditionnelle (état changé) est « consommé ». Comportement voulu et prudent.
- Le refus d'un code déjà utilisé à la connexion n'a pas de test unitaire dédié (absent avant la correction aussi).

## Joué (résultats réels, sans `AUTH_SECRET` dans l'environnement)

- `pnpm install --frozen-lockfile`, `pnpm prisma generate` : OK.
- `tsc --noEmit` (projet entier) : 0 erreur.
- Vitest `src/features/admin-auth` + `src/lib/__tests__/auth*` : 7 fichiers, 50 tests réussis, 0 échec.
- Vitest `src/server/auth`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts` : 8 fichiers, 109 tests réussis.
- Contre-épreuve : réservation retirée localement de `codeAccepte`, 2 tests sur 3 de `anti-rejeu-totp-actions.spec.ts` rougissent ; fichier restauré.
- Non joué : `next build`, bundle, Playwright, intégration sur base.
