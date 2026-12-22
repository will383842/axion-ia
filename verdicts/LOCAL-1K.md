# Verdict LOCAL-1K

**Fait** (commit 755c6eca5 sur `claude/local-socle`) : liste blanche de tournures par indicateur dans `controle.ts`. Un chiffre n'est accepté que si sa proposition (déjà découpée par le contrôle : `;` `.` ligne, virgule, « et ») correspond à une tournure permise ; sinon motif `chiffre_tournure_non_reconnue`. Refus explicites en plus : autre échelle (préfixes de la consigne, « l'est » seulement comme point cardinal), commune du département (via `ctx.villesDuDepartement`), variation (signe collé, préfixes), autre unité. Le nom du département et « s'élève à » sont retirés avant ces recherches (« Nord », « Corse-du-Sud », « s'élève » ne refusent plus à tort). Règles précédentes gardées en filet.

**Tests réels** : `vitest run src/server/equipe/fiche-departement` : 263 passés, 0 échec. Prettier, ESLint et tsc propres sur le dossier. Nouveau bloc « LOCAL-1K » : 12 cas acceptés (un à trois par indicateur) et 26 refusés (au moins un par famille de la consigne).

**Cas légitimes perdus** (tests mis à jour) :
- Séries sans mot-clé dans leur proposition (« 2 500 créations d'entreprises en 2021, 11 400 en 2022 » : seule la 2 500 passe ; « 12 000 en 2022 » refusé).
- « au 31 décembre 2023 » : seule la date « au 1er janvier AAAA » est permise.
- « ce territoire » à la place du nom du département, et tout mot hors liste (« permanents », « totale » hors population…).
- « Entreprises de l'Isère … : 98 500 entreprises » (le mot « entreprises » en tête n'est pas permis avec la forme « N entreprises »).

**Incertain** :
- `entreprises` et `etablissements` n'ont pas de tournure dans la consigne : j'ai posé les formes analogues (« N entreprises », « [nombre d'] entreprises … N » ; idem établissements, « actifs » toléré).
- Population : « population (totale|municipale) » est admis aussi en tête de la forme « N habitants » (« Population de l'Ain en 2024 : 679 000 habitants »), sinon le cas le plus courant tombait.
- Entre le mot-clé et N, seuls les morceaux permis (nom, « en AAAA », « de », « : »…) sont tolérés, sauf créations et offres (rien entre, comme demandé).
- `:` ne coupe pas la proposition (les tournures « (de|:) N » en ont besoin).
- Non lancé : suite complète du dépôt.
