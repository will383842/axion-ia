## Lot L6 : les échanges sur la fiche personne

- Bloc « Échanges » au-dessus des traces : fils réunis de toutes les demandes ordinaires de la personne (envoyés et reçus, dans l'ordre), via `lireFilConversation`.
- Bouton « Répondre » vers sa dernière demande (ancre `#echanges`), téléphone (rôle qui voit les coordonnées) et pastille d'état commercial posée sur la personne, jamais sur une trace apporteur ou candidature.
- Corps lisible seulement avec `peutVoirEmailsDesFiches`. Aucun bloc pour une personne sans demande ordinaire ; une panne de lecture se dit.
- `lireFichePersonne` : + `submissionIds`, `telephone`, `ficheClientId`, `adresseDemande` (lecture seule, pas de migration).
- Nouveau `src/features/echanges/fil-personne.ts` (réunion pure + lecture, 10 demandes les plus récentes).
- Tests : `fiche-personne-echanges.spec.tsx`, `fil-personne.spec.ts`.

Pas de migration, ni ci.yml, ni schema.prisma. Testé par la CI (pas de build local).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
