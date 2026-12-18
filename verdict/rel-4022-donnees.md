# Relecture PR #4022 — angle DONNÉES et SÛRETÉ (lecture seule)

Tête relue : f61b5ba1d5e2c6d71222a90e978e6a7753d3b39c (brouillon).

VERDICT = A CORRIGER

## Défauts

1. **Détection des demandes de TEST inopérante en production** — `src/server/equipe/demandes/garde-test.ts:12-14` et `:26` (aussi `suivi-garde.ts:172-183`).
   `Submission.contactName` et `contactEmail` sont chiffrés (`enc:v1:…`, lus ailleurs via `decryptPii`, ex. `garde-clic.ts:217`). `estSoumissionDeTest` passe le texte chiffré à `ficheDeTestProbable` : ni le domaine de la maison, ni le mot « test/essai » ne peuvent y apparaître. Résultat : aucune demande de test n'est jamais repérée, donc elles déclenchent toujours l'alerte Telegram et gonflent compteurs et pastille. Les tests unitaires ne le voient pas : `garde.spec.ts:34` moque `decryptPii` en identité. Correction : déchiffrer (try/catch, lecture impossible = « pas un test »), et tester avec un vrai chiffré.

2. **Doublons fermés comptés comme « à appeler » et classés « prise en charge »** — `suivi-garde.ts:436-441` (`compterGardesAFaire`) et `suivi-garde.ts:~109` (`classer`, cas REPRISE) ; fermeture écrite en `garde.ts:536-550`.
   Un doublon fermé reçoit `repriseAt` (motif `garde_doublon_clos`), `rappelAxionAt` reste nul : il satisfait `repriseAt not null` et entre dans la pastille « à appeler » pour toujours (personne ne l'appellera, il n'a pas de prise en charge). Dans le suivi, `etatGardeDepuisLigne` le range en REPRISE donc « prise en charge ». Contredit « doublon ne déclenche pas prise en charge ». Correction : exclure `repriseMotif = garde_doublon_clos` de la pastille et de la catégorie `prise_en_charge`.

3. **Origine d'un doublon non déterministe** — `garde.ts:227-241` (`findFirst` sans `orderBy`, consommé en `:296-312`).
   Plusieurs lignes d'origine possibles (dont un autre doublon, `promesseClientAt` nul) : l'échéance héritée peut être celle d'un doublon et non de l'offre réelle, la fermeture du doublon peut donc précéder ou suivre l'offre d'origine. Correction : filtrer `promesseClientAt not null` et trier par `gardeJusquAt` décroissant.

## Points vérifiés, sans défaut

- Clic contre caducité : écriture conditionnée de part et d'autre (`gardeJusquAt gt/lte maintenant`), transaction SERIALIZABLE avec relance ; un seul gagne. Double clic : le second reçoit `deja`. Le refus d'un doublon (`garde-clic.ts:133`) est placé avant tout effet.
- Interrupteur éteint (`garde.ts:695-706`) : `envoyer` et `alerter` neutralisés, donc aucun e-mail ni Telegram ; les offres posées se ferment (pas d'orphelines figées). Seule écriture résiduelle : la prise en charge de la règle commune, voulue.
- Idempotence : chaque passe est un `updateMany` conditionné (`repriseAt: null`), une relance ne double ni trace ni alerte.
- Aucune purge ni suppression de données de personnes ; les tests restent listés. Aucune migration, aucun schéma touché. Aucun montant ni secret dans le diff.
- Coordonnées et cloisonnement : pas de nouvelle exposition ; les lectures restent filtrées par `apporteurId`. Le diff ne modifie pas la lecture des coordonnées avant acceptation.
- Changement de `heureLimiteGarde` (avant 9 h → jour ouvré suivant) : n'affecte que les nouvelles demandes, les échéances déjà posées sont inchangées.
