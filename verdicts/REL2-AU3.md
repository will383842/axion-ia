BON

# Relecture finale AU3 — PR #4525, commit 3974af70, contre `origin/main`

Tous les points à corriger le sont. Aucune régression trouvée.

- **Limiteur en panne** : corrigé. Vrai module avec stockage injoignable : `main` ne reconnaît pas la panne ; la PR refuse, rend `panne: true` et signale. Stockage sain : le seuil s'applique comme avant.
- **Message pendant la panne** : corrigé pour la signature, les pièces et les trois avenants (accepter et décliner). Le code `?refus=panne` a bien son texte sur les deux pages. Un vrai dépassement garde l'ancien message.
- **Sel absent** : corrigé. Journal et alerte Sentry, une fois par processus, avec le seul nom de l'erreur (ni IP, ni jeton).
- **Photo de « Ma page »** : corrigé. Lien invalide, dossier restreint ou non signé : refus avant la lecture du fichier. `demanderMaPage` refait ses contrôles ; un dossier signé suit le même parcours.
- **Tests sans le correctif** (sources de `main`) : 17 échecs, sur les 4 fichiers de test modifiés ou ajoutés ; avec le correctif, tout est vert.

Joué : `src/app/apporteur` (225 fichiers, 2 970 tests) ; limiteur, page d'équipe, avenants, connexion, RGPD, formateur, audit terrain (120 fichiers, 1 494 tests) ; signature et `avenant-page` (8 fichiers, 133 tests) ; ESLint, Prettier et `tsc` : verts.
Non joué : E2E, `next build`, tests d'intégration ; `apporteurs-reseau` joué en partie seulement (coupé par le temps, aucun échec vu). La CI de ce commit est annulée (brouillon) : attendre son verdict vert avant fusion.

Secondaire, non bloquant :
- `page-equipe.ts:253` et `:261` disent encore « Trop de tentatives » ou « déjà en cours d'envoi » pendant une panne.
- Sel absent : la limite reste commune à tous (inchangé, désormais alerté) ; `actions-declaration.ts` avale encore ce cas sans alerte.
- Portée : le refus sur panne devient effectif pour tous les appels du site qui le déclarent. C'est voulu et annoncé dans la PR.
