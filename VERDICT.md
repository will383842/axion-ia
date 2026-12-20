# Relecture 4213 v2, angle exactitude

Tête relue : `55745336f296cd1739aed1493219e0906615cbc1` (branche `claude/appel-avant-allumage`, PR #4213), contre `origin/main`.

**Verdict : BON AVEC RÉSERVES** (aucun bloquant, aucun important ; trois mineurs et deux limites de la relecture).

## Ce qui a été vérifié, et qui tient

- **Une seule règle d'émission** (`reception-en-service.ts`) : réception en service = `equipe.garde_demandes` ET `equipe.appel_reception` ; e-mail permis = réception en service OU offre réellement posée. Elle est lue au même endroit par la naissance d'une offre (`garde.ts`), les gestes (`messages-gestes-appel.ts`), l'attribution (`emetteurs-appel.ts`), le rattrapage (`rattrapage-emails-appel.ts`) et le contrôle au départ (`relecture-au-depart.ts`). Aucun ancien contrôle d'interrupteur isolé ne subsiste dans ces fichiers.
- **Réception éteinte** : aucune nouvelle offre ; la demande est reprise « sans offre » (`garde.ts:596`), jamais « entreprise déjà suivie ». Lecture sans cache dans la transaction ; base muette = fermé.
- **Un interrupteur sur deux** : l'un ou l'autre éteint donne le même résultat, pas d'offre. Les deux éteints : rien ne part.
- **Offre déjà posée puis interrupteur éteint** : `gardeJusquAt` ou un état né d'une offre garde tous ses e-mails. L'attribution du même apporteur ne touche pas `gardeJusquAt` (`attribution-appel.ts`, branche « même apporteur »), donc l'offre reste « posée » après `attribuee`.
- **Reprise sans offre / attribution par l'équipe réception éteinte** : `attribuee` et `forcee` ne comptent pas comme offre, aucun e-mail « attribuée ». Couvert par des tests.
- **Préavis de résiliation** : `aUnPreavis` retiré de `motifApporteurInactif`. Ce changement ne touche que des e-mails d'appel (deux appelants seulement : `motifCommunAppelApporteur` et `relireClientEssai`), il est cohérent avec `avenantAppelFini` (le préavis ne finit pas l'avenant) et il est testé. La fin effective, le retrait et la résiliation exécutée retiennent toujours.
- **Acceptation de l'avenant** (`acceptation-appel.ts`) : transaction Serializable avec relance, verrou de la ligne en première requête, éligibilité (statut, SIREN, retrait, résiliation) et contrat relus avec `tx`, heure `maintenantTx` prise dans la fonction relancée, alerte après la transaction. L'éligibilité sous verrou est la même que `nonEligibiliteAvenantAppel`.
- **Alertes** : les clôtures « ailleurs » (`close_autre`, `attribuee`, `forcee`) sont écartées des étapes u1 à u3 dans la requête et sur la ligne ; U4 reste inchangée. Les OR avec `null` sont corrects pour la logique SQL.
- **Console** : l'interrupteur `equipe.avenant_appel` ne garde plus que « proposer » et « accepter » ; la fin demandée et le renvoi restent possibles pour qui a un avenant accepté. Texte du runbook et libellés cohérents avec le code.
- **Gabarit `apporteur-examen-appel-non-retenu`** : ajouté partout où un nom de gabarit doit l'être (envois, politique de boîte d'envoi, types de file, catalogue, cliquet). Il n'a pas de `gabaritRepli` : le runbook le dit et demande de vérifier le worker avant `equipe.console_appels`.

## Constats

### Bloquant

Aucun.

### Important

Aucun.

### Mineur

1. `src/server/equipe/demandes/reception-en-service.ts` (`ETATS_NES_D_UNE_OFFRE`, état `close_autre`) : `cloreDemandesPourAutreDeclaration` (`cloture-autre-declaration.ts`) clôt toute demande « ouverte » sans exiger d'offre. Une demande du régime appel sans reprise ni garde (créneau très court avant la pose) deviendrait `close_autre` sans `gardeJusquAt`, donc « offre posée » au sens de la règle. Effet : un e-mail d'appel pourrait partir réception éteinte pour cette seule demande. Très improbable (réception éteinte, une demande est reprise « sans offre » avant), sans donnée exposée. Correctif possible : n'accepter `close_autre` que si `gardeJusquAt` ou `appelContactId` est posé, ou le noter comme voulu.
2. `acceptation-appel.ts` (construction de `preuve`, ~l. 225) : `accepteAt` de la preuve et `texteRempli` utilisent l'heure prise avant la transaction, alors que la colonne `accepte_at` utilise `maintenantTx`. L'écart est de quelques secondes (plus si la transaction est relancée). Sans effet sur la validité ; pour une preuve exacte à la seconde, dériver la preuve de `maintenantTx`.
3. `acceptation-appel.ts` : si le contrat change de version entre la lecture hors transaction et le verrou, la personne reçoit « contrat changé » (et l'équipe l'alerte) même si la vraie cause est une inéligibilité apparue entre-temps. Sûr (rien n'est écrit), message légèrement imprécis.

## Limites de cette relecture

- Le fichier `DECISIONS-WILL-REGLE-APPEL-2026-12-18.md` n'existe pas sur `origin/consignes/s3` : la règle a été comparée à ce que disent le verdict de correction (`verdict/corr-4213-finale`), le runbook et les commentaires du code, pas aux décisions elles-mêmes. À confirmer par une personne qui les a sous les yeux, en particulier le choix « préavis ne retient plus l'e-mail ».
- Les tests Postgres (`*appel*-postgres.spec.ts`) et le parcours Playwright 29/31 n'ont PAS été rejoués ici (pas de base ni de build dans cette session).

## Tests lancés (résultats réels, sur la tête relue)

- Vitest `src/server/equipe/demandes`, `src/server/email/__tests__/relecture-au-depart.appel.spec.ts`, `src/lib/equipe`, `src/app/apporteur/dossier`, `src/features/apporteurs-reseau/avenant-page` : **368 fichiers verts, 5 215 tests passés, 61 sautés**.
- Vitest `src/server/equipe/cli`, `src/server/equipe/__tests__`, relecture au départ appel, `src/lib/email/v2027`, gabarit apporteur non retenu appel : **27 fichiers verts, 635 tests**.
- Vitest `tests/unit/ci` en entier + `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : **252 fichiers verts, 1 sauté (2 302 tests passés)**.
- Non lancé : tsc, prettier et eslint (déjà annoncés propres dans le verdict de correction, non rejoués) ; retrait d'une garde pour voir rougir un test non rejoué.
