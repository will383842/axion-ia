# Relecture de contrôle PR #4022 — angle EXACTITUDE + DONNÉES (lecture seule)

Tête relue : 30c2ede6 (brouillon). Lecture du diff et des fichiers de la tête. Les tests n'ont pas été rejoués ici (pas de node_modules dans la routine).

VERDICT = BON

Les défauts des deux relectures précédentes sont corrigés. Aucun défaut bloquant ne reste.

## Défauts anciens, un par un

1. Test « doublon se ferme à l'heure de l'origine » qui ne rougissait pas : CORRIGÉ. `garde.spec.ts` ~l.529 : réception 15:30Z (16 h 30 Paris), origine 17:00Z, attendu = origine et ≠ lendemain 10:00Z. Sans le bloc `limiteOrigine`, la limite serait le lendemain : le test rougit.
2. Refus de clic sur doublon sans test : CORRIGÉ. `garde-clic.spec.ts` : cas `promesseClientAt: null` → `{ok:false, raison:"refus"}` et aucune écriture. La fixture `base()` pose désormais la promesse.
3. Plafond 1000 : CORRIGÉ pour le compte. `suivi-garde.ts:455` fait un `count` exact ; seule la soustraction des tests est bornée à 1000 lignes. Au-delà, la pastille ne peut que dépasser le vrai chiffre, jamais le sous-estimer. C'est écrit dans le commentaire (l.433-437) et testé (« 1 500 demandes donnent 1 500 »).
4. Détection TEST sur texte chiffré : CORRIGÉ. `garde-test.ts` déchiffre (`decryptPii`, try/catch, illisible = « pas un test »). `garde-test.spec.ts` utilise de vrais chiffrés (`encryptPii`, clé de test factice) : adresse de la maison, mot « essai », vraie demande, valeur abîmée. Clé absente : `decryptPii` rend un texte de remplacement, donc « pas un test » : une vraie demande n'est jamais tue.
5. Doublons comptés « à appeler » : CORRIGÉ. Exclusion `repriseMotif null OU ≠ garde_doublon_clos` dans la pastille (`suivi-garde.ts:450`) ; `classer` rend `null` pour un doublon fermé (l.143), donc plus « prise en charge ». Testé.
6. Origine non déterministe : CORRIGÉ. `garde.ts:237` filtre `promesseClientAt not null` ; tri `gardeJusquAt desc (nulls last)` puis `id asc` (l.241). Testé sur le where et l'ordre.

## Courses et doubles clics

- Fermeture d'un doublon : `updateMany` conditionné (`repriseAt null`, `rappelPersonneAt null`, `promesseClientAt null`, `gardeJusquAt <= maintenant`). Une relance ne double ni trace ni fermeture. Le compteur `reprises` ne bouge pas, aucune alerte, aucune prise en charge.
- Clic contre caducité : inchangé, écriture conditionnée de part et d'autre ; le second clic reçoit `deja`. Le refus du doublon est placé avant tout effet.
- Orphelines : `updateMany` conditionné ; l'alerte est sautée pour un test, la reprise est écrite quand même.

## Données

- Rien de purgé : aucune suppression, aucun `deleteMany`, aucun SQL brut. Les demandes de test restent listées, seules l'alerte Telegram et les compteurs les ignorent.
- Pas de migration, pas de `schema.prisma`, rien sous `prisma/` ni `.github` dans le diff. La colonne `promesseClientAt` vient de la migration 20261216230000, déjà dans `main`.
- Dépôt PUBLIC : aucun montant, aucun secret, aucune clé réelle. `CLE_DE_TEST` est factice (`0123456789abcdef` × 4, marquée « jamais une vraie clé »). Les tests utilisent des adresses fictives ; `prenom.fictif@axion-ia.com` est l'adresse de la maison volontairement fictive.

## Remarques non bloquantes

- Une ligne ancienne de régime garde sans `promesseClientAt` serait fermée comme doublon (sans prise en charge, sans alerte). La colonne et le régime sont arrivés dans la même migration, interrupteur non allumé : risque théorique. À confirmer sur les données de prod avant d'allumer.
- Interrupteur éteint : `passerEcheances` appelle toujours `priseEnCharge` (écriture, sans e-mail ni alerte). Déjà signalé, à confirmer par Will.
- Pastille : le `findMany` plafonné n'a pas d'`orderBy` ; sans effet sur l'exactitude vers le haut, mais le sous-ensemble des 1000 lignes n'est pas stable. Cosmétique.
