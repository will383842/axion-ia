# Relecture PR #4022 — angle EXACTITUDE (lecture seule)

Tête relue : f61b5ba1 (brouillon). Base : eec068d7.

VERDICT = A CORRIGER

Les 4 correctifs sont justes dans le code. Deux tests censés les verrouiller ne rougissent pas sans le correctif.

## Ce qui est vérifié et bon

- (1) Horaires. Reçue un jour ouvré de 9 h à 16 h (16 h exclu) → 18 h le jour même. Sinon (avant 9 h, après 16 h, week-end, férié) → 11 h du jour ouvré STRICTEMENT suivant (`src/lib/equipe/garde-demande.ts:96`). La branche « avant 9 h → 11 h le jour même » est bien retirée. Les tests couvrent 08:59, 09:00, 15:59, 16:00, jeu 02:00, week-end, 24-25/12, 31/12-01/01, Pâques 2027, Ascension, Toussaint et les deux changements d'heure (CEST 09:00Z, CET 10:00Z). Sans le correctif, 3 tests rougissent.
- (2) Interrupteur éteint (`garde.ts:695-706`). `passerEcheances` et `passerOrphelines` tournent avec `envoyer` et `alerter` muets, et `passerRappels` ne tourne pas. 2 tests rougissent sans le correctif. Le test « aucun rappel même pour une offre qui court » est écrit dans la même série ; le code n'appelle pas `passerRappels`, donc il passe.
- (6) Doublon. `vueCarteGarde` rend limite=null et boutons=false (le test rougit sans le correctif). `passerEcheances` le ferme avec `repriseMotif: garde_doublon_clos`, sans `priseEnCharge` et sans alerte (le test rougit sans le correctif).
- (4) Demandes de TEST. Elles passent par `ficheDeTestProbable` via `garde-test.ts`. Pas d'alerte Telegram (reprise ET orpheline), pas dans les compteurs ni la pastille, mais toujours listées. Rien n'est supprimé. 4 + 2 tests rougissent sans le correctif.
- Pas de migration, pas de `schema.prisma`, aucun interrupteur allumé. Aucun montant ni secret ajouté. Pas de « Grenoble », pas de « Axion-IA » seul dans un texte visible.
- Suites relues, 95/95 vertes en local : garde-demande, garde, suivi-garde, garde-vue.

## Défauts

1. `src/server/equipe/demandes/__tests__/garde.spec.ts:512` — le test « un doublon se ferme à l'heure limite de l'offre d'origine » ne rougit PAS sans le correctif. `RECUE` (l.477) = 09:30Z = 10:30 Paris, donc `heureLimiteGarde(RECUE)` = 17:00Z, soit exactement `origine`. Le correctif de `poserGarde` (`garde.ts`, bloc `limiteOrigine`) peut être retiré sans que ce test change. Correction : prendre une `origine` différente de 17:00Z (ex. 2026-12-16T15:00:00Z, avant la limite de 17:00Z) et attendre exactement cette valeur.
2. `src/server/equipe/demandes/garde-clic.ts:133` — le refus de clic sur un doublon (`promesseClientAt === null` → `RefusClic("refus")`) n'a aucun test unitaire. Remettre le fichier de base fait passer les 289 tests de `src/server/equipe/demandes`. Le seul garde-fou est la fixture d'intégration (`isolation-entre-apporteurs.spec.ts`, ~l.1503), qui pose maintenant la promesse mais n'asserte pas le refus. Correction : ajouter dans `garde-clic.spec.ts` un cas « ligne avec `promesseClientAt: null` → refus ».
3. `src/server/equipe/demandes/suivi-garde.ts:436` — `compterGardesAFaire` passe de `count` à `findMany({ take: 1000 })`. La pastille est plafonnée à 1000 au lieu d'être exacte. Mineur : le plafond ne se déclenchera sans doute pas, mais le commentaire ne le dit pas. Option : une requête `count` avec exclusion des soumissions de test.

## Remarques (non bloquantes)

- Interrupteur éteint : `passerEcheances` appelle toujours `dep.priseEnCharge` (écriture de la prise en charge de la Société). Ni e-mail ni alerte, donc conforme à la demande, mais ce n'est plus « n'écrit rien ». À confirmer par Will.
- Une ligne ancienne sans `promesseClientAt` (offre posée avant la colonne) serait traitée comme un doublon : fermée sans prise en charge. À vérifier sur les données de prod.
- Les tests contiennent `will@axion-ia.com` (adresse de la maison, nécessaire pour exercer `ficheDeTestProbable`). Dépôt public : acceptable, mais une adresse fictive en `@axion-ia.com` suffirait.
