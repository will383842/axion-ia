BON — REL-AU11, PR #4565, tête `0e55024a`, relue contre `origin/main`. Aucun point bloquant.

**Exactitude.** La confirmation reste affichée, que la page soit redessinée avant ou après la réponse. Fonctions serveur non touchées.
**Jeton.** Consommé dans la même transaction qu'avant ; recharger rend le message neutre. **Fuite** : sur le questionnaire, HTML complet identique (jeton et valeurs aléatoires neutralisés) pour un lien utilisé, expiré ou inconnu ; retrait : même texte (e2e).
**Sonde (4 fichiers du correctif remis à `main`, non commitée).** Unitaires : 4 rouges sur 8 ; e2e : 2 rouges sur 5, les deux sur la confirmation. Avec le correctif : 8 verts sur 8.
**E2E.** Build de production, Postgres et Redis locaux : les 10 tests joués 2 fois, 20 verts sur 20, 4 workers, sans reprise, pendant un autre build. Chromium préinstallé, pas la version de la CI.
**Autres contrôles.** Vitest équipe (214 fichiers, 2 905 verts), types, ESLint, Prettier : verts. Fusion avec `main` sans conflit. Non joué : Gate B (PR en brouillon), suite e2e entière.
**Non bloquant.**
- `tests/e2e/fixtures/equipe-jeton.ts` : attente fixe de 2 s dans `exigerConfirmation`. Elle ne peut pas faire rougir à tort, mais raterait un remplacement plus tardif.
- La description de la PR dit encore « Défaut trouvé, non corrigé » : à mettre à jour avant de la passer en prête.
