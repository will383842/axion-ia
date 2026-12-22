# AU2 — cohérence des calculs

**Verdict : FAIT** — PR brouillon n° 4523 (branche `claude/au2-coherence-argent`).

Corrigé : (1) vigilance : nouvelle commission comptée en TTC comme le cumul ; (2) message « introuvable » du contrôle registre rendu exact (paiement en attente) ; (3) pages formation et session : régime TVA lu par `regimeTvaDepuisConfig` ; (4) commentaire du verrou TVA corrigé ; (5) `equipe.rappels` relu au départ pour les rappels d'invitation.

Tests : vitest sur 35 fichiers (src/server/email/__tests__, src/server/qualiopi/legal, vigilance-cumul-ttc, controle-registre-apporteurs, page-equipe-invitation) : 518 passés, 0 échec. eslint et prettier --check : propres. `tsc --noEmit` : sans erreur. Les tests du point 1 échouent sans le correctif (vérifié).

Reste : CI complète à lire, PR à passer « prête » après relecture.
