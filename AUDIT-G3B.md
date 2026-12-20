# Audit court G3b : « résultats d'envoi » des e-mails apporteurs et collaborateurs (lecture seule)

But : vérifier que chaque e-mail automatique du système apporteurs / pages collaborateurs / règle « appel réel » laisse une trace de résultat lisible en console (envoyé, refusé, ignoré avec sa raison), sans refus muet.
1. Repère les envois : `src/server/email/outbox-policy.ts`, les gabarits `src/server/email/templates`, les appels d'envoi dans `src/server/equipe`, `src/features/apporteurs-reseau`, `src/server/apporteurs` (adapte les chemins).
2. Pour chaque type d'e-mail : où le résultat est enregistré, ce que la console affiche, les cas où un échec ou un refus n'est ni enregistré ni affiché (« refus muet »). Regarde aussi `console-actions.ts` (refus muets signalés).
3. Rends une liste courte classée : « à corriger avant allumage » / « plus tard », avec fichier:ligne et correctif proposé en une phrase. NE MODIFIE AUCUN CODE.
Verdict dans `VERDICT.md` sur la branche neuve `verdict/audit-g3b` : première ligne `FAIT — N constats (dont X avant allumage)`. Dépôt PUBLIC : rien de secret.
