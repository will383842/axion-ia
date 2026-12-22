FAIT

PR #4553 (brouillon), branche `claude/au8-nom-de-marque`.

- « Axion-IA.com » en entier dans `candidature-recue.tsx`, `guide-ia-envoi.tsx` (FR et EN) et cinq questions de `questionnaires.ts`.
- Références de test alignées : instantané du guide IA, référence de l'accusé de candidature, `ip-en-clair-et-gabarit.spec.ts`.
- Vitest ciblés verts (src/lib/email en entier, équipe, guides, candidatures) ; tsc, eslint et prettier verts.
- Reste, hors périmètre : `src/content/guide-ia-formulaire.ts:140` (texte de réinscription, affiché dans le même e-mail) et `src/content/guides-reseau.ts:78` (case de consentement) disent encore « Axion-IA » seul.
