# Corrections de l'avenant n° 2 (contrat 2.11) avant son activation

Branche de départ : `claude/avenant-2-11-parcours` (à jour sur origin). Crée `claude/avenant-2-11-corrections-finales`, PR BROUILLON vers `claude/avenant-2-11-parcours`, titre neutre. Verdict dans `verdict/avenant-2-11-corrections-finales`, fichier `VERDICT.md`.
Lis d'abord `git show origin/verdict/relecture-4205:VERDICT.md` et `git show origin/verdict/avenant-2-11-tests:VERDICT.md`.
Une autre routine travaille sur `claude/signature-2-11` (signature directe) : ne modifie pas `signature.ts`, `contrat-v2-9.ts`, ni l'écran de signature ; dans `regle-attribution.ts`, changement le plus petit possible. Avant de finir, regarde `git diff origin/claude/avenant-2-11-parcours...origin/claude/signature-2-11` et vérifie par `git merge-tree` que les deux se réunissent.

## À faire (test rouge d'abord, puis code minimal)
1. Relecture, point 1 : versions lues sur la LIGNE, sans condition d'interrupteur ; une ligne n° 1 garde exactement sa charge d'avant. Interrupteur éteint : relance d'une ligne 2.11 refusée avec un message clair.
2. Point 2 : « peut-on proposer le n° 2 ? » reste sous `contrat2_11Actif()` ; « le n° 2 enregistré produit-il effet ? » se lit sur l'avenant en vigueur à la date jugée (2.11), quel que soit l'interrupteur et la notice. Même principe pour un contrat SIGNÉ en 2.11. L'interrupteur `reservationSuffit` garde son rôle. Aucun changement pour qui n'a ni n° 2 enregistré ni contrat 2.11 signé. Tests : les trois lignes du tableau de la relecture rendent `reservation`.
3. Point 3 : NE PAS toucher au modèle figé ni à son empreinte. Pour un apporteur signé en 2.6 (ou autre version antérieure) avec l'avenant n° 1 en vigueur, la valeur qui remplit VERSION_SIGNEE devient « <version signée>, portée à la version <version en vigueur> par l'avenant n° 1 ayant pris effet le <date> » ; date de contresignature et empreinte restent celles du contrat signé. Le contrôle des versions admises continue de porter sur la version EN VIGUEUR (2.8 ou 2.9). Sans avenant n° 1 : rendu identique à aujourd'hui. Vérifie la phrase complète rendue et que l'écran, la preuve et le PDF montrent la même.
4. Point 4 : RIEN à faire (textes déjà sur `main`, identiques). Vérifie seulement que le diff contre `main` de `texte-avenant-2-11.ts` est vide.
5. Points 5 et 7 : ordre défini des lignes en mode éteint ; échec de remplissage au clic rendu en refus clair « Votre dossier est incomplet, écrivez-nous. », rien d'écrit, équipe prévenue par le moyen existant.
6. Point 9 : « Proposer à tous » du n° 2 n'inclut pas un apporteur qui a décliné ce même avenant ; l'équipe peut encore le lui proposer un par un. N° 1 inchangé.
7. Verdict des tests, constat 1 : titre `# ` rendu comme un titre dans le PDF (mise en page seulement).
8. Constat 2 : le contrat 2.11 joint doit être lisible par la personne, sans champ `{{…}}`. Au clic, figer dans la preuve le contrat rempli (texte et empreinte) à côté de l'empreinte du modèle ; le PDF joint utilise ce texte et son pied porte les deux empreintes, clairement nommées. Preuve sans ce champ : comportement d'aujourd'hui. N° 1 inchangé.
9. Constats 3 et 4 : tableaux du contrat atteignables au clavier ; cases cochées avant l'hydratation conservées (lire l'état réel des cases au montage). Pas de hausse de poids notable.

## Contrôles
Rejoue `tests/unit/ci` en entier, `src/features/apporteurs-reseau`, les gabarits d'e-mail, le test Postgres `avenant-2-11-parcours-postgres`, et Playwright `29-avenant-2-contrat-2-11` si possible. Retire chaque garde une fois pour prouver que le test rougit. Aucune migration, aucun interrupteur allumé, aucun montant, aucun détail interne dans la PR.
Outils : Read/Grep/Glob pour lire et chercher ; commandes Bash simples, une à la fois. Ne pose jamais de question. Pousse à chaque étape.
