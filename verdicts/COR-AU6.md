FAIT

COR-AU6, PR #4531, commit `a57f2ef8` sur `claude/au6-commission-partners` (toujours en brouillon).

- Bloquant argent : `payloadDevisSigne` passe toutes les lignes de formation « à qualifier », sans montant, si une ligne est sous son prix public et qu'une autre, non nulle, est au-dessus du sien ou sans prix public. Format inchangé. Un test par cas, comparé au moteur sur le total ; les 2 sont rouges sans le correctif.
- Borne d'arrondi (un demi-centime par ligne, plus un demi-centime pour la commande) : écrite dans l'en-tête de `commission.ts`, testée de 1 à 10 lignes en formation (même palier), audit et intégration.
- Secondaires argent 2 à 5 : en-tête (contrat inconnu, contrôles côté Partners), commentaire du zéro corrigé, tests ligne offerte et quantité fractionnaire. `GRILLE_VERSION` et grille publiée inchangées, seulement commentées : à décider avec Partners.
- Secondaire données : la ligne récurrente bloquée porte son `commissionId` (permis par le contrat v3).
- Effet assumé : règle appliquée à la lettre, donc une formation remisée avec une ligne récurrente sans prix public part aussi « à qualifier », alors que le moteur saurait la calculer. Prudent, aucun montant faux.
- Non fait (hors demande) : exemple `devis.signe` de `fixtures.v3.json`, à régénérer avec une base locale.
- Joués, verts : vitest partners, partners-sync, concordance et commissions du réseau (83 fichiers, 1678 tests, 6 « todo ») ; `tsc` ; `partners:inertie`, `partners:cliquet-ecrivains` ; ESLint, Prettier.
- Non joués : intégration Postgres, E2E, CI complète (PR en brouillon). Moteur, migrations, Dockerfile, CI et drapeau non touchés.
