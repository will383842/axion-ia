BON AVEC RÉSERVES — PR n° 4220, tête 014f0a71e554cda22b715daaa60a0ee75a490910 (branche `claude/2fa-codes-secours`, partie de `claude/2fa-codes-secours-table`)

## Ce qui est fait

- 10 codes de 80 bits, montrés une fois à l'activation (copier, télécharger), stockés en SHA-256 de « id du compte + code ».
- Usage unique : écriture conditionnelle (`usedAt: null`) qui doit toucher exactement une ligne, dans la transaction Serializable de connexion, après le mot de passe.
- Connexion par code TOTP : ne lit jamais la table. Anti-rejeu Redis `SET NX EX 120`, dans `authorize` seulement.
- Champ `codeSecours` séparé de `totp`, normalisé comme lui. Adresse IP lue dans les en-têtes, plus dans le formulaire.
- « Changer de téléphone » (mot de passe + code TOTP ou de secours, remise à zéro, déconnexion), « Régénérer mes codes », réinitialisation par un autre super_admin et script de secours : les codes ne servent plus.
- Aucune migration ni schéma de la PR 4 touché ; aucun interrupteur ; 2FA toujours facultative.

## Joué, avec résultats réels

- `tsc --noEmit` : propre. Prettier (version du dépôt) et ESLint sur les fichiers changés : propres.
- Vitest : `src/features/admin-auth`, `src/features/admin-users`, `src/server/auth`, `src/lib/__tests__/auth-codes-secours.spec.ts`, `tests/schemas`, écrans `2fa` : tout vert.
- `tests/unit/ci` en entier + `a11y/structure-document`, `rate-limit`, `limites-connexion-admin`, `e2e-harness/delai-interne-sous-le-budget` : 253 fichiers verts, 1 sauté (2306 tests verts).
- Intégration sur vraie base : `tests/integration/auth` (même code deux fois, et 8 envois en parallèle : un seul gagnant ; table absente : refus) et `tests/integration/emails-manuels/regles-comptes-super-admin.spec.ts` : 18 verts.
- Gardes retirées une par une, test rouge constaté, garde remise : `usedAt: null` (2 tests d'intégration rouges), anti-rejeu TOTP (1 rouge), adresse IP prise dans le corps du formulaire (2 rouges).
- Cas écrits : même code de secours deux fois, même TOTP deux fois, callback `credentials` appelé directement, table absente + TOTP valide = connexion réussie.

## Non joué

- `vitest related` : il n'a pas abouti (plus de 25 min, puis coupé). Remplacé par les dossiers touchés listés plus haut.
- `next build`, `pnpm bundle:check`, `pnpm bundle:apporteur` : non lancés ; le poids de la console n'est pas mesuré. Aucun plafond n'a été modifié.
- Parcours e2e Playwright (connexion avec code de secours, activation) : non joués.
- Test de la garde « un code et un TOTP ensemble » : joué en unitaire seulement.

## Réserves

1. `.github/` : non touché ; la CI de la PR fait foi.
2. « Effacer les codes » est fait en les marquant utilisés (`usedAt`), car le dépôt interdit tout `deleteMany`. Les lignes restent en table.
3. `auth.config.ts` (callback `session`) et `auth-jeton-admin.ts` n'ont pas été modifiés : rien n'en avait besoin. La déconnexion de « Changer de téléphone » vaut pour le navigateur courant.
4. Le second commit de la branche n'a pas la ligne `Co-Authored-By` (corriger par un nouveau commit n'est pas possible sans réécrire l'historique).
5. Activation : si la table des codes est absente, l'activation de la 2FA échoue avec un message clair (tout ou rien), la connexion par TOTP d'un compte déjà activé reste intacte.
