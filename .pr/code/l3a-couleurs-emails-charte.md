# L3a — Couleurs des e-mails conformes à la charte (§ 13.2)

## Ce que ça change

Les e-mails d'Axion-IA.com n'utilisent plus les anciennes couleurs interdites par la charte § 13.2 :

- fond ivoire `#faf8f3` (au lieu de `#f6f1e8`) ;
- bouton, liens et bandeau du haut en `#b23f16` (au lieu de `#c24a1b`), sans les dégradés `#cf5527` et `#d1561f` ;
- liens en terracotta, plus jamais en bleu (`#1a4dd9`) ; le lien du logo ne retombe plus sur le bleu par défaut du moteur d'e-mails (`#067df7`) ;
- texte `#1a1815`, texte secondaire `#524b41`.

Fichiers : `src/lib/email/templates/_layout.tsx`, `appel-rappel.tsx` (carte récapitulative).

## Tests

- Neuf : `__tests__/couleurs-charte.spec.ts` (rouge d'abord) : aucune couleur interdite dans `src/lib/email/templates/*`, parité avec `COULEURS_MARQUE`, HTML rendu sans ancienne couleur.
- Mis à jour : le test du lien de suppression (terracotta et non bleu) et l'instantané de l'invitation (changement de couleurs uniquement).
- Vitest `src/lib/email`, `src/server/email` : vert. `pnpm typecheck` : vert (il demande `NODE_OPTIONS=--max-old-space-size=13000`, il manque de mémoire à 8 Go). `pnpm lint` : 0 erreur.

## Risques et contrat app / worker

- Aucun schéma Prisma, aucune migration, aucun nouveau gabarit, aucune forme de job changée.
- Le worker rend lui-même certains gabarits : la couleur change quand chaque conteneur atterrit, sans effet fonctionnel.
- Seuls les nouveaux envois changent (HTML figé en base pour les réponses déjà préparées).
- `src/server/email/apercu/catalogue.ts` ne contenait aucune couleur interdite : inchangé.
- `pnpm-lock.yaml` : non touché, aucune réinstallation.
- Reste à faire hors lot : relire l'aperçu de la console, et les teintes secondaires de `_layout.tsx` (bordures, halo) non visées par § 13.2.
