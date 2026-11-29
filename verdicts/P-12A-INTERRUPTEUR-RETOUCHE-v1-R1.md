VERDICT OK sha=6facfe13 (R1) — 7 fichiers (+423/-4), aucun fichier interdit ; vitest tests/retouche-prise + tests/usine/inventaire + interrupteurs-inventaire : 14 fichiers, 338 tests verts ; tsc : 162 erreurs avant et après, aucune dans les fichiers touchés ; aucune mutation lancée

Détail :

- Tête vérifiée : 6facfe13ff05dea334d61b0e026b71d9d7fe8613 (3 commits de correctif sur master).
- Périmètre : actions.ts, page.tsx, InterrupteurRetouchePrise.tsx, reglage-retouche-prise.ts, retouche-prise.test.ts, et deux inventaires (divers, facecam-animee). Rien sous .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret.
- Cohérence : la clé `facecamAnimee.ameliorerPrise` est importée de facecam-animee.ts (jamais recopiée), même règle `=== true` que la chaîne, éteint par défaut.
- Tests de master figés et élargis : `interrupteurs-inventaire.test.ts` échoue sur origin/master (2 tests : `facecamAnimee.ameliorerPrise` et `epingles.articlesAuto*` ni en table ni exclus). Sur la branche il passe. facecam-animee : constantes 9→10. divers : constantes 0→1, exclusCles 0→3 (clés de données `derniere`/`faits`/`compteur`). L'ajout `epingles.articlesAuto` dans divers corrige une rupture déjà présente sur master, nécessaire pour que ce garde passe.
- Promesses et tests nommés : défaut éteint, `"true"`/1/null lus éteints, lecture qui lève → éteint, écriture refusant le non-booléen, action allume/éteint + journal + revalidation, pas de journal si valeur inchangée, refus de 9 valeurs non booléennes sans écriture (CHOIX_INCONNU), sans session refusé, composant (état optimiste, désactivation pendant l'enregistrement, retour arrière sur échec ou exception), page (redirection sans session, titre/paragraphe, actif=true).

REMARQUES NON BLOQUANTES :

- Aucune mutation exécutée à la main : à faire en PR de suivi.
- tsc : les 162 erreurs sont identiques à master (tests/zernio, etc.), non liées.
- Installation faite avec `pnpm install --frozen-lockfile --ignore-scripts --store-dir` hors du magasin par défaut ; `prisma generate` lancé.
