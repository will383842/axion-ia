# Relecture Opus de CONTRÔLE — PR #4022 (offre de priorité, lot A), après correction

- Tête relue : `30c2ede6` (brouillon). Commits : `b05fc347` (lot A), `f61b5ba1` (fixture), `30c2ede6` (corrections des trois relectures).
- Lu : les trois verdicts (`rel-4022-opus`, `rel-4022-exactitude`, `rel-4022-donnees`), `gh pr diff 4022`, le code autour.
- Lecture seule : rien n'a été poussé sur la branche de la PR.
- Exécuté en local à la tête : 49 fichiers de tests (equipe/demandes, garde-demande, espace apporteur, admin) → **583 verts**.
  Puis **18 retraits de correctif, un par un** (le correctif retiré, la suite relancée, le fichier remis), détail plus bas.
- CI à la tête : « Gate A · per-commit » **verte** (types, lint, gardes), Gate D verte. Les deux verdicts exigés sont rouges
  parce que la PR est en brouillon (attendu).

## VERDICT = A CORRIGER

**Le code est juste** : les 13 défauts des trois verdicts sont corrigés, et les décisions voulues sont toutes respectées.
Aucune régression sur l'argent, l'accord ou les courses. Il reste **seulement trois tests manquants** (gravité MINEUR) :
deux correctifs peuvent être retirés sans qu'aucun test ne rougisse, et un test ne vérifie pas ce qu'il annonce. C'est
environ 30 lignes de tests, sans changement de code.

## Défauts

1. **MINEUR — Correctif sans test : un doublon n'est plus dans « Offres en cours » (espace V10).**
   `src/app/apporteur/dossier/[id]/[jeton]/_v10/VueDemandesV10.tsx:163` (`d.garde.promesseClientAt !== null &&`).
   Si on retire la ligne, les 1 499 tests restent verts. Sans elle, un doublon serait listé parmi les offres à prendre,
   sans bouton et sans heure limite. Ajouter un test de rendu de `VueDemandesV10` (ou de `ListeAFaire`) : une offre et son
   doublon → une seule ligne dans « Offres en cours ».

2. **MINEUR — Correctif sans test : la date de la demande d'origine sur la carte d'un doublon.**
   `src/app/apporteur/dossier/[id]/[jeton]/demandes/garde-lecture.ts:59` (`avecOrigineDesDoublons`), appelée en `:49`.
   Si on remplace `return avecOrigineDesDoublons(lues)` par `return lues`, tout reste vert : `carte-garde.spec.tsx` donne
   `origineRecueAt` directement. Ajouter un test de la fonction : même SIREN, vraie offre plus ancienne → sa date. Un autre
   doublon, une demande plus récente ou un autre SIREN → pas de date.

3. **MINEUR — Test qui ne vérifie pas ce qu'il annonce : « interrupteur éteint : aucun rappel ».**
   `src/server/equipe/demandes/__tests__/garde.spec.ts:223`. Pour le test, on a fait appeler `passerRappels` interrupteur
   éteint (`garde.ts:705-707`) : il reste vert. En effet, la doublure n'abonne aucun apporteur au rappel, et
   `passerRappels` rend 0 avant toute lecture. L'exactitude l'avait déjà noté. Le comportement est juste (la branche
   éteinte n'appelle pas `passerRappels`, et `emails-garde.ts:57` refuse d'envoyer), mais aucun test ne le protège.
   Abonner l'apporteur au rappel dans ce test (`apporteursAvecRappel` non vide).

## Les défauts des trois verdicts, un par un

| Verdict | Défaut | État | Test qui rougit sans le correctif |
|---|---|---|---|
| opus 1 (GRAVE) | Interrupteur éteint : clic refusé puis offre caduque + prise en charge 3.5 | **Corrigé.** `garde-clic.ts:96-102` n'interroge plus l'interrupteur ; `garde-actions.ts:71-76` passe par `dossierSigne` ; `garde-lecture.ts:31-38` lit toujours les demandes du régime ; `page.tsx:68-73` garde la page ouverte pour elles. La pose reste coupée (`poserGarde`), aucun rappel. | oui : garde-clic (2), garde-actions (1), garde-lecture-coordonnees (1) |
| opus 2 / données 1 (GRAVE) | Détection TEST sur texte chiffré | **Corrigé.** `garde-test.ts:13-28` : `decryptPii` AVANT `ficheDeTestProbable` ; illisible = « pas un test ». | oui : 3 tests, avec un vrai `encryptPii` |
| opus 3 (GRAVE) | Doublon fermé affiché « Offre terminée… art. 3.5 » | **Corrigé.** `garde-vue.ts:41-45` (`estDoublon`), `CarteGarde.tsx:174-184` (« Demande en double », jamais `termineeLigne`), pas de point de frise. | oui : carte-garde (1), garde-vue (3) |
| opus 4 (MOYEN) | Interrupteur éteint : alerte interne coupée | **Corrigé.** `garde.ts:705` : seul `envoyer` est coupé, `alerter` part (les demandes de test restent exclues). | oui (2) |
| opus 5 / données 2 (MOYEN) | Doublon fermé en « prises en charge » et dans la pastille | **Corrigé.** `suivi-garde.ts:143` (`classer` → `null`) et `:446-452` (exclusion du motif, `null` traité à part). | oui (1 + 1) |
| opus 6 / exactitude 3 (MINEUR) | Pastille plafonnée à 1 000 | **Corrigé.** `count` exact moins les tests repérés parmi 1 000 ; plafond commenté (déborde vers le haut seulement). | test « 1 500 → 1 500 » |
| opus 7 (antérieur) | L'avenant promet un rappel envoyé seulement sur option | Non traité, hors lot A (texte d'avenant, à aligner avant L8). | — |
| exactitude 1 | Le test d'héritage de l'heure limite d'un doublon ne rougissait pas | **Corrigé.** Reçu à 16 h 30, origine à 18 h le jour même. | oui |
| exactitude 2 | Refus du clic sur un doublon sans test | **Corrigé** (`garde-clic.spec.ts`). | oui |
| données 3 | Origine d'un doublon non déterministe | **Corrigé.** `garde.ts:236-244` : `promesseClientAt not null`, tri `gardeJusquAt desc nulls last, id asc`. | oui : le filtre et le tri, chacun retiré à part |
| exactitude (remarque) | Adresse de la maison dans les tests | **Corrigé** : `prenom.fictif@axion-ia.com`, plus aucun `will@` dans le diff. | — |

Les autres correctifs, retirés un par un : horaire « avant 9 h → jour même » remis (3 rouges) ; doublon fermé avec prise en
charge (1 rouge) ; tests alertés à l'échéance (1 rouge). L'e-mail à l'apporteur rétabli interrupteur éteint ne fait rien
rougir : ce retrait ne change rien au comportement, car `passerEcheances` et `passerOrphelines` n'appellent jamais
`envoyer`. Ce n'est pas un défaut.

## Décisions voulues

- Interrupteur éteint : le clic reste ouvert jusqu'à l'heure limite pour les offres déjà posées (refus après l'heure,
  refus pour un doublon, transaction SERIALIZABLE inchangée), e-mail à l'apporteur coupé, alerte interne gardée, aucun
  rappel, case de rappel cachée. ✅
- Détection TEST après `decryptPii`. ✅
- Doublon fermé : pas de texte « non déclarable art. 3.5 », hors pastille du suivi, hors « prises en charge », aucune
  `priseEnCharge`. ✅ (voir la remarque A pour la pastille héritée.)
- Origine d'un doublon déterministe. ✅
- Horaires : jour ouvré de 9 h à 16 h (16 h exclu) → 18 h le jour même ; sinon → 11 h du jour ouvré strictement suivant
  (`garde-demande.ts:88-97`). ✅

## Ce qui a été cherché en plus (argent, accord, courses) : rien de nouveau

- **Course clic / échéance interrupteur éteint** : les deux écritures sont conditionnées en sens opposé
  (`gardeJusquAt gt` / `lte`), un seul gagne. L'acceptation reste dans la transaction et le verrou SIREN de `reserver`.
- **Coordonnées** : interrupteur éteint, une demande du régime non acceptée reste masquée (`etat !== "RESERVEE"`). C'est
  plus strict qu'avant, où l'ancienne vue était rendue telle quelle.
- **Doublon** : il ne peut pas être accepté (refus avant toute écriture). Il se ferme sans prise en charge, ce qui ne
  bloque aucune entreprise. Il ne peut plus servir d'origine.
- Aucune migration, `schema.prisma` intact. Aucun interrupteur allumé (`regimeDemande` rend toujours `false`). Aucun
  montant ni secret dans le diff (dépôt public). Pas de « Grenoble ». Pas de « Axion-IA » seul dans un texte visible
  (« Demande en double », « Même entreprise que votre demande du … : rien de plus à faire. »).

## Remarques (antérieures à la PR, à traiter avant L8, non bloquantes ici)

A. **Les chemins hérités de la fenêtre de rappel ne filtrent pas le régime `garde_v3`.** `file-rappel.ts:208` (file de
   rappel de la console) et `console.ts:649` / `demandes-nav-counts.ts:34` (premier terme de la pastille) lisent toutes
   les demandes sans regarder `regime`. Une demande du régime (offre en cours, doublon, offre caduque) y apparaît donc
   comme « Axion-IA.com maintenant ». Une offre caduque compte deux fois dans la pastille (ancien terme +
   `compterGardesAFaire`). Pire : pendant la priorité de l'apporteur, la file de rappel peut inviter la Société à appeler
   le client. Aucune ligne `garde_v3` n'existe tant que L8 n'est pas livré, mais il faut le régler avant.
B. Console « Offres en cours » (`suivi-garde.ts:145`) : un doublon OUVERT y est encore classé « offre » et compté. C'est
   un affichage interne, sans effet sur l'apporteur. Le sortir comme le doublon fermé serait plus cohérent.
C. Interrupteurs `fenetre_rappel` et `garde_demandes` éteints : l'accueil de l'espace ne montre pas de lien vers la page
   des demandes (`lecture.ts:48`). L'apporteur qui a une offre encore ouverte y arrive par le lien de son e-mail. C'était
   déjà le cas avant la PR.
