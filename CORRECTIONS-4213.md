# Corrections de #4213 avant allumage

Branche `claude/appel-avant-allumage` (PR #4213, brouillon, déjà à niveau avec `main`). Pousse des commits ordinaires sur CETTE branche ; n'ouvre aucune PR, ne la passe pas prête, ne fusionne rien.
Lis et cherche avec Read/Grep/Glob ; commandes Bash simples, une à la fois.

Lis d'abord en entier `git show origin/verdict/relecture-4213-b:VERDICT.md`. Avant de finir, regarde aussi si `origin/verdict/relecture-4213-a` existe : si oui, corrige ses défauts « bloquant » et « avant allumage ».

À corriger :
1. **A1** : choix retenu = aligner le CODE. Une offre déjà posée garde tous ses e-mails (gestes, attribution, rattrapage) même si l'un des deux interrupteurs est éteint ensuite ; aucune NOUVELLE offre n'est posée. Une seule règle partagée : réception en service OU offre réellement posée. Tout éteint depuis toujours : rien ne part, comme avant. La note d'allumage doit dire exactement ce que fait le code.
2. **A2** : réception hors service au moment de la pose → motif « sans offre », jamais « entreprise déjà suivie ». Aucune nouvelle valeur d'énumération, aucune migration.
3. **A3** : remettre au vert les deux fichiers Postgres cités en allumant les deux interrupteurs dans leur montage, et ajouter « réception éteinte après la pose ». Ne jamais affaiblir une assertion.
4. **A4** : trois cas en vraie base dans `avenant-appel-postgres.spec.ts` : verrou, avenant de contrat enregistré pendant l'acceptation, deux acceptations simultanées (une seule acceptation, une seule notification, deux réponses « ok »).
5. Mineurs 1, 2 (ne compter que l'offre réelle), 3 (bouton désactivé pendant l'envoi, `useFormStatus`), 4 et 6. Le mineur 5 est ACCEPTÉ tel quel : le renvoi de l'exemplaire reste possible interrupteur éteint ; l'écrire dans la note.

Tests rouges d'abord. Puis : types, ESLint et Prettier des fichiers changés, tests unitaires des dossiers touchés, `tests/unit/ci`, `tests/unit/e2e-harness`, les tests Postgres `tests/integration/apporteurs/*appel*` et `rattrapage-emails-appel-postgres`, par petits lots. Poids de la console : plafond jamais relevé.

Rendu : `VERDICT.md` sur la branche `verdict/corrections-4213` (branche neuve partie de `origin/main`, ce seul fichier) : première ligne BON / BON AVEC RÉSERVES / À CORRIGER avec la tête finale ; liste de ce qui est fait ; ce qui a été réellement joué et les résultats ; ce qui ne l'a pas été. Dépôt public : aucune donnée privée.
