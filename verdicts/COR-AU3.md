FAIT

# Correction AU3 — PR #4525, commit 3974af70 (toujours en brouillon)

1. Limiteur : une commande en erreur compte comme une panne (`checkRateLimit`, `consulterRateLimit` ; signalement seul dans `enregistrerTentative`). Portée annoncée dans la PR : tous les appels qui déclarent « refuser ».
2. En panne, plus de « trop d'essais » : `?refus=panne` (avenants page et appel), message de panne (signature, pièces, avenant).
3. Tests de l'effet : 2 appels exigés, aucune écriture ni décision en cas de refus, plus des témoins où l'écriture a lieu.
4. Commentaire de la famille `activite` corrigé ; empreinte d'IP indisponible : alerte Sentry unique, nom de l'erreur seul.
5. « Ma page » : dossier restreint ou non signé refusé avant la lecture de la photo.

Tests : 280 fichiers, 3 710 tests verts (`src/app/apporteur`, limiteur, avenants, signature, page d'équipe) ; ESLint, Prettier, tsc verts. Sans le correctif, 16 des nouveaux tests échouent.
Non joués : E2E, `next build`, reste de `apporteurs-reseau` en entier. CI non attendue.
Reste, hors consigne : `page-equipe.ts` (deux limites par dossier) dit encore « Trop de tentatives » ou « déjà en cours d'envoi » pendant une panne.
