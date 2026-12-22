# Verdict LOCAL-1J

**Fait** (commit d9e9beecb sur `claude/local-socle`, un seul commit pour les 4 points) : unicité des valeurs par indicateur (motif `chiffre_plusieurs_valeurs_pour_l_indicateur`), marqueurs de sous-ensemble, complément obligatoire (entreprise / emploi), mots interdits par indicateur, refus de « % » et « point » hors taux de chômage. Dates : un jour suivi d'un mois (« 31 décembre ») n'est pas compté comme valeur.

**Tests réels** : `vitest run src/server/equipe/fiche-departement` : 224 passés, 0 échec. ESLint et tsc propres sur le dossier. Les 9 cas de refus de la consigne sont des tests.

**Cas légitimes tombés** (règle gardée stricte, tests mis à jour) :
- « 2 500 créations en 2021, 11 400 en 2022 » : tombe faute de « d'entreprises » (point 3) ; tests réécrits avec « créations d'entreprises », qui passent.
- « chômage en 2024 : 6,2 % (contre 7,1 % …) » : 6,2 refusé (deux valeurs, même année).
- « 1 280 000 habitants en 2021, dont 450 000 dans la métropole » : 1 280 000 refusé aussi (la 450 000 de série n'a pas d'autre année).
- « 6,2 %, 18,5 % chez les moins de 25 ans » : 6,2 refusé aussi.

**Incertain** : les nombres comme « 25 ans » comptent comme valeurs (plus strict, voulu) ; mots interdits cherchés dans la proposition de la valeur et celle du mot-clé ; non lancé : suite complète du dépôt.
