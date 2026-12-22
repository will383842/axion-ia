FAIT

PR #4539 (brouillon), branche `claude/au7-suites-au2`.

- `organisme.ts` : mention de TVA des PDF lue par `regimeTvaDepuisConfig`, ajouté à `tva-verrou-pages.spec.ts`.
- `tva.ts` : documentation du verrou mise à jour, code inchangé.
- `commissions.ts` : `maintenant` passé à `cumulVigilanceCents` ; test ajouté (rouge sans le correctif).
- Tests : 810 fichiers vitest verts (apporteurs-reseau, documents, financements, legal), joués en plusieurs passes ; tsc 0 erreur, eslint et prettier verts.
- Reste, hors périmètre : `facturation.ts:409` appelle `cumulVigilanceCents` sans `maintenant` (horloge par défaut).
