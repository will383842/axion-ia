# Entreprise prise en charge par la Société : refus à la saisie ou file d'attente ? (#39)

> Note de conception, 2026-12-02. Aucun code modifié. Base : `main` à `4a8e58e2` (#2676, prise en
> charge Société, art. 3.5, en production).

## Verdict

**Le contrat 2.8 impose la file d'attente, pas le refus.** Il ne laisse aucun choix.

Le refus actuel à la saisie, quand la Société occupe l'entreprise, est contraire à l'article 3.5.
Il crée aussi un indice sur l'occupant : un apporteur qui présente une entreprise tenue par un
autre apporteur voit « à l'étude », puis « pas disponible / en attente ». S'il présente une
entreprise tenue par la Société, il reçoit tout de suite « Cette déclaration n'a pas pu être
enregistrée. ». Deux réponses différentes selon l'occupant, c'est exactement ce que l'art. 3.5
interdit.

La correction tient en une PR courte, **sans migration**. Mais **retirer le refus ne suffit pas**.
Deux contrôles reposent aujourd'hui sur ce refus (cf. § 4). Il faut les poser dans la même PR,
sinon une déclaration postérieure pourrait être validée contre la Société.

## 1. Ce que dit le contrat en vigueur (2.8)

Source : `src/features/apporteurs-reseau/contrat-v2.ts` (`CONTRAT_VERSION = "2.8"`, l. 44). Article 3.5, l. 213-217. Même logique dans l'avenant `avenant/texte-avenant-2-8.ts`, art. 2.1, l. 62-80.

- **L. 213** : « Une entreprise peut être déjà prise **par un autre apporteur ou par la Société ou
  ses préposés** […]. **L'effet pour l'Apporteur est le même quel que soit l'occupant, et la
  Société ne révèle jamais qui occupe une entreprise donnée.** » Et : « lorsqu'une déclaration et
  une prise en charge par la Société […] portent sur la même entreprise, **la première déclaration
  ou prise en charge prime** ».
- **L. 214** : « Deux déclarations au plus sont conservées en attente par entreprise […]. Lorsque
  la réservation provisoire ou l'attribution en cours, **ou la prise en charge de l'entreprise par
  la Société ou ses préposés, prend fin**, l'Apporteur dont la déclaration est en attente au
  premier rang en est informé et dispose de quinze jours pour déclarer à nouveau l'entreprise ;
  lorsque la réservation provisoire a pris fin à son terme sans validation, ces quinze jours ne
  s'ouvrent qu'à l'expiration des 30 jours […] ». Et : « Aucune réservation ne naît d'une
  déclaration conservée sans nouvelle déclaration ».
- **L. 216** : « La prise en charge […] obéit aux **mêmes bornes** que celles qui s'imposent à
  l'Apporteur » (60 jours, 6 mois, une seule prolongation, 30 jours de repos). Et : « La Société ne
  prend pas en charge une entreprise pendant le délai de quinze jours ouvert à l'Apporteur en
  attente au premier rang. »
- **L. 217** : la réserve des 30 jours après « une déclaration de sa part refusée **ou en
  attente** » ne s'applique pas à « une entreprise dont […] une prise en charge au profit d'un autre
  occupant était en cours ». Le contrat prévoit donc bien une déclaration **en attente** derrière
  une prise en charge Société.
- **Art. 3.3, l. 197** : « La Société **enregistre** la déclaration » puis répond. Le refus de
  l'art. 3.3 bis (c), l. 199, ne vise qu'une entreprise qui a **déjà deux déclarations en
  attente**.

**Conclusion juridique.** L. 214 nomme expressément la fin d'une prise en charge Société comme
événement qui ouvre la fenêtre du premier rang. Une file derrière la Société est donc prévue, et
l. 213 en impose l'identité de traitement. La déclaration doit être **enregistrée** puis **conservée
en attente** (dans la limite de deux), comme derrière un apporteur.

## 2. La file d'attente existante quand un apporteur occupe

Parcours actuel quand un apporteur A occupe et que B présente la même entreprise :

1. **Saisie.** `declarerEntreprise` (`declaration-entreprise.ts:112`) ne regarde que les
   déclarations de B lui-même (l. 130-154), puis appelle `creerPresentation`
   (`presentations.ts:296`). La présentation de B est créée « à traiter », statut `reservee`, avec
   sa ligne `PresentationReservation` de 60 jours. B voit « à l'étude ». Rien n'est révélé.
2. **Console.** « Bien reçu » est refusé par `refusBienRecu` (`presentations.ts:703-768`) :
   `MESSAGE_DEJA_ATTRIBUEE`, `MESSAGE_EN_REPOS`, etc. Will répond alors « Pas disponible ».
3. **Mise en file.** `appliquerReponse` (`presentations.ts:946`) passe la présentation en
   `deja_connue` puis appelle `mettreEnAttente(tx, id)` (l. 983-985) dans une transaction
   sérialisable. Résultat : `en_attente`, ou `file_complete` si deux déclarations sont déjà vivantes
   (`file-attente.ts:68-106`). L'e-mail « pas disponible » porte `attente: conservee | file_complete`.
4. **Passage quotidien.** `passerFileAttente` (`file-attente.ts:215`) traite l'extinction à
   12 mois, l'effacement des fenêtres échues, puis l'ouverture du premier rang. Il faut alors que
   `perimetreLibre` → `perimetreOccupe` soit faux, **Société comprise** (`occupation.ts:106-117`), et
   que `avoirEuUneFinDOccupationDepuisLEcartement` soit vrai.

**Le garde-fou de la console couvre déjà la Société.** `refusBienRecu` renvoie
`MESSAGE_PRISE_EN_CHARGE_SOCIETE` (`presentations.ts:718-728` ; texte l. 603-604 : « … Répondez
« Pas disponible » à cet apporteur. »). Les étapes 2 à 4 fonctionnent donc telles quelles pour une
entreprise tenue par la Société. La seule pièce qui manque est l'étape 1 : la déclaration n'est
jamais créée.

> Les lignes « 550-556 » citées par la relecture Opus ne correspondent plus à `main` : ce sont
> `compterParOnglet` et `lireApporteursSignes`. Les trois sites réels du refus sont
> `declaration-entreprise.ts:155-166`, `presentations.ts:378-387` (contrôle hors verrou) et
> `presentations.ts:407-414` + `441-446` (contrôle sous verrou et son message). Le contrôle
> `presentations.ts:718-728` (`refusBienRecu`) **doit rester** : c'est lui qui oriente Will vers
> « Pas disponible ».

## 3. Que devient un apporteur en file à la fin de la prise en charge Société ?

- **Premier rang : c'est déjà juste.** `perimetreOccupe` lit la prise en charge vivante avec les
  mêmes bornes qu'un apporteur : 60 jours, protégée 6 mois, rendez-vous pris en attente, 30 jours
  de repos après `echueAt` (`occupation.ts:208-247`). `passerPrisesEnCharge` tourne AVANT
  `file-attente` (`prise-en-charge-societe.ts:305-317`). Le premier rang est donc informé au
  premier passage où la prise en charge n'occupe plus rien. Après une prise en charge échue, cela
  arrive **après** les 30 jours de repos, comme l'exige l. 214. Les 15 jours sont ensuite protégés
  contre une reprise par la Société (`prendreEnCharge`, motif `fenetre_premier_rang`,
  `prise-en-charge-societe.ts:117-119`). Tout cela est verrouillé par
  `__tests__/prise-en-charge-fin-ouvre-la-file.spec.ts` et
  `prise-en-charge-jamais-reveler-l-occupant.spec.ts:93-…`.
- **Rang suivant : il y a un trou.** Le rang 2 n'est prévenu qu'à une **nouvelle** fin
  d'occupation après l'écartement du rang 1 (Q-F1, `RANG_2_PROMU_AVEC_FENETRE = false`).
  `avoirEuUneFinDOccupationDepuisLEcartement` (`file-attente-rang-suivant.ts:42-51`) ne cherche
  cette occupation que dans `presentationEntreprise` (`reservee|confirmee|terminee`, `recueAt ≥`
  écartement). **Une prise en charge Société née après l'écartement n'y est pas vue.** Exemple : le
  rang 1 laisse passer ses 15 jours, la Société prend en charge l'entreprise, puis la prise en
  charge prend fin. Le rang 2 n'est jamais informé, et sa déclaration s'éteint à 12 mois. Cela
  contredit l. 214 (« ou la prise en charge […] prend fin »). Aujourd'hui, ce trou n'existe que si
  le rang 2 est entré en file derrière un apporteur. Une fois la file derrière la Société ouverte,
  il devient courant.

## 4. Ce que le refus à la saisie protégeait (à reposer dans la même PR)

Le refus faisait qu'**aucune** présentation d'apporteur ne coexistait avec une prise en charge
vivante. Une fois ce refus retiré, la déclaration de B reste en `reservee`, avec sa ligne de
réservation, tant que Will n'a pas répondu. Le délai est de quelques jours en pratique, sans borne
en théorie. Deux chemins la prennent alors pour un occupant légitime :

1. **Validation par rendez-vous.** `validerParRendezVous` (`validation-rendez-vous.ts:177`)
   applique la règle du plus ancien horodatage **entre apporteurs** (l. 370-470 : « Jamais deux
   apporteurs »). Il **ignore la Société**. Or le rapprochement propose toute `reservee` dont
   `recueAt ≤ prisAt` du rendez-vous (`rapprochement-rendez-vous.ts:398`). Un rendez-vous pris par
   la Société pour sa propre prise en charge pourrait donc être proposé, puis validé, au profit de
   B. B serait alors attribué contre la Société, première en date : c'est l'inverse de l. 213.
2. **Prolongation de la prise en charge.** Au terme de la protection, `passerPrisesEnCharge` refuse
   la prolongation si `perimetreOccupeParPresentation` est vrai
   (`prise-en-charge-societe.ts:383-392`, « Jamais de double occupation »). Une déclaration de B
   non encore traitée, postérieure à la prise en charge, ferait **perdre à la Société sa
   prolongation** de l'art. 3.4.

Ces deux contrôles se règlent sur l'horodatage de l. 213 : une déclaration reçue pendant que la
Société occupait est postérieure et ne peut ni être validée ni déloger la Société.

## 5. Plan de la PR (courte, sans migration)

Branche suggérée : `fix/apporteurs-file-derriere-societe-39`. Fichiers touchés :
`declaration-entreprise.ts`, `presentations.ts`, `validation-rendez-vous.ts`,
`prise-en-charge-societe.ts`, `occupation.ts`, `file-attente-rang-suivant.ts` et leurs tests.
Aucun schéma Prisma, aucune énumération, aucune forme de job. Le contrat app↔worker n'est pas
touché : `file-attente-rang-suivant.ts` et `prise-en-charge-societe.ts` sont lus par le worker, mais
seulement en lecture de tables déjà posées par #2676, et la lecture tolère l'absence de table.
`next.config.ts` et le bloc images ne sont pas touchés.

### 5.1 Tests rouges d'abord

| # | Fichier | Test | Rouge aujourd'hui parce que… |
|---|---------|------|------------------------------|
| R1 | `__tests__/declaration-entreprise.spec.ts:198-205` | **Réécrire** : « une entreprise prise en charge par la Société est REÇUE comme derrière un apporteur (art. 3.5) ». Attendus : `{ ok: true }`, `creerPresentation` appelé une fois, `priseEnChargeSocieteOccupe` **jamais appelé** par `declarerEntreprise` | refus `MESSAGE_NEUTRE` l. 157-166 |
| R2 | `__tests__/la-saisie-console-n-antidate-jamais.spec.ts:146-151` | **Réécrire** : Société occupe → `r.ok === true`, `h.create` appelé une fois | refus l. 381-387 |
| R3 | idem `:154-166` | **Adapter** l'ordre : `["verrou apporteurs-siren:732829320", "create"]`. Le verrou advisory reste, aucune lecture Société | 2 lectures Société |
| R4 | idem `:173-178` | **Réécrire** : « prise en charge enregistrée entre-temps : la saisie passe quand même (la file la prendra) », `h.create` appelé | `return null` l. 407-414 |
| R5 | **nouveau** `__tests__/prise-en-charge-declaration-mise-en-file.spec.ts` | Avec `prise-en-charge-faux.ts` et `file-attente-faux.ts` : prise en charge vivante, puis `creerPresentation` ok, puis `refusBienRecu` (via `appliquerReponse("bien_recu")`) rend `MESSAGE_PRISE_EN_CHARGE_SOCIETE`, puis `appliquerReponse("pas_disponible")` crée une `declarationEnAttente` `en_attente`, et la 3ᵉ donne `file_complete` | R1/R2 empêchent la création |
| R6 | **nouveau** cas dans `__tests__/validation-rendez-vous.spec.ts` | Présentation `reservee` reçue le 2026-11-15, prise en charge enregistrée le 2026-11-01 et vivante à cette date : `validerParRendezVous` lève un `Refus`, aucune écriture `valideeAt` | aucun contrôle Société |
| R7 | **nouveau** cas dans `__tests__/prise-en-charge-*.spec.ts` (étape prolongation) | Prise en charge protégée à terme, fait de prolongation présent, **et** une présentation `reservee` reçue APRÈS `enregistreeAt` : la prise en charge est **prolongée** | `perimetreOccupeParPresentation` vrai, donc `termineeAt` |
| R8 | **nouveau** cas dans `__tests__/file-attente-passage.spec.ts` (ou un spec dédié au rang suivant) | Rang 1 `effacee` le J, prise en charge Société `enregistreeAt` J+3, échue puis repos fini : le rang 2 est **informé** | `avoirEuUneFinDOccupationDepuisLEcartement` → `false` |
| R9 | contrôle | `prise-en-charge-jamais-reveler-l-occupant.spec.ts` et `prise-en-charge-fin-ouvre-la-file.spec.ts` restent verts sans retouche | — |

### 5.2 Changements

1. **`declaration-entreprise.ts`**
   - Supprimer le bloc l. 155-166 (« G (art. 3.5) … `return { ok: false, message: MESSAGE_NEUTRE }` »).
   - Retirer l'import `priseEnChargeSocieteOccupe` (l. 37).
   - Commentaire : « Art. 3.5 : l'effet est le même quel que soit l'occupant. La déclaration est
     enregistrée ; la console répond « Pas disponible » et la met en file (`refusBienRecu`). »

2. **`presentations.ts` — `creerPresentation`**
   - Supprimer le contrôle hors verrou, l. 378-387.
   - Sous verrou (l. 403-414) : **garder** `pg_advisory_xact_lock(hashtext('apporteurs-siren:'||siren))`
     et retirer le `if (priseEnChargeSocieteOccupe(...)) return null`. Le verrou sert encore :
     `prendreEnCharge` relit `perimetreOccupe` sous le même verrou
     (`prise-en-charge-societe.ts:116-117`). Il verra donc la présentation qui vient d'être créée et
     refusera la Société si l'apporteur est premier, ce qui est la règle de l'horodatage.
   - Supprimer la branche `if (!cree)` l. 441-446. `cree` n'est plus jamais `null`.
   - **Garder** `refusBienRecu` l. 718-728 et `MESSAGE_PRISE_EN_CHARGE_SOCIETE` l. 603-604. Ils ne
     sont montrés qu'à la console.
   - L'import `DbSociete` peut tomber s'il n'a plus d'usage dans le fichier. `priseEnChargeSocieteOccupe`
     reste importé pour `refusBienRecu`.

3. **`validation-rendez-vous.ts` — `validerParRendezVous`** : à placer juste avant « Jamais deux
   apporteurs » (l. 371), après la lecture de `p` :
   ```ts
   // Art. 3.5 : une déclaration reçue pendant une prise en charge de la Société est postérieure ;
   // elle ne peut être que conservée en attente, jamais validée contre la Société.
   const perim = (await lireEtablissements([p.id], tx)).get(p.id)!;
   if (await priseEnChargeSocieteOccupe(
         { siren: p.siren, siret: perim.siret, entreprise: perim.entreprise },
         p.recueAt, tx as unknown as DbSociete))
     throw new Refus(MESSAGE_SOCIETE_PREMIERE);
   ```
   On évalue à la date `p.recueAt` : c'est l'antériorité qui compte, pas l'état du jour.
   `priseEnChargeOccupe` (`occupation.ts:208-231`) ne travaille que sur des bornes de dates, ce qui
   le permet. Ajouter `MESSAGE_SOCIETE_PREMIERE`, réservé à la console (le nom de la Société y est
   permis), par exemple : « La Société avait pris cette entreprise en charge avant cette
   déclaration : répondez « Pas disponible » à cet apporteur. »

4. **`occupation.ts` + `prise-en-charge-societe.ts` — prolongation**
   - `lireAutresOccupants` (`occupation.ts:55-98`) : ajouter une option `recuesAvant?: Date`,
     traduite par `recueAt: { lt: recuesAvant }` dans `commun`. Elle est relayée par
     `perimetreOccupeParPresentation(…, opts)` (l. 120-149).
   - `passerPrisesEnCharge` : ajouter `enregistreeAt: true` au `select` de la l. 372, puis passer
     `{ recuesAvant: l.enregistreeAt }` à l'appel l. 388-392. Une déclaration postérieure à la prise
     en charge ne peut pas la déloger. Ce qui était « jamais de double occupation » vaut toujours
     pour les déclarations antérieures, qui ne peuvent exister qu'en cas d'anomalie.

5. **`file-attente-rang-suivant.ts` — rang suivant après une prise en charge** (l. 42-51)
   - Après la lecture `occupation` vide, lire aussi `priseEnChargeSociete.findMany({ where:
     { siren, enregistreeAt: { gte: dernier } }, take: 1 })`. Comme `occupation.ts:180-200`, le
     délégué peut être absent et la table manquante (`tableAbsente`) donne `false`.
   - Le type `Db` gagne `priseEnChargeSociete?` en option. Les deux appelants sont
     `file-attente.ts:301` (passage) et `presentations.ts:691` (console). Les deux passent `prisma`
     ou un `tx`. Si leur type `Pick<…>` ne porte pas le délégué, repli sur le client global, comme `occupation.ts:180-182`.
   - Garder le filtre de périmètre aligné sur `cleFile` : une prise en charge sur un autre SIRET ne
     compte pas pour une ligne SIRET.

### 5.3 Ce que la PR ne change pas (parité voulue avec le cas « apporteur occupant »)

- B voit « à l'étude » puis « pas disponible » : même délai humain, même texte. Rien ne distingue
  les deux occupants. **Ne pas automatiser** la réponse « Pas disponible » à la saisie quand la
  Société occupe. Une réponse instantanée serait elle-même un indice sur l'occupant (art. 3.5 :
  « ne révèle jamais »).
- La présentation non traitée de B porte une ligne de réservation de 60 jours, comme derrière un
  apporteur. Si Will ne répond jamais, cette ligne pourrait vivre jusqu'à son échéance. Le problème
  existe déjà à l'identique dans le cas « apporteur occupant », et la PR ne l'aggrave pas. Les
  seuls effets propres à la Société (validation, prolongation) sont fermés par 5.2-3 et 5.2-4.
  À traiter à part, si besoin, dans un lot « déclaration postérieure jamais réservée ».
- Art. 3.3 bis (c) : la 3ᵉ déclaration est enregistrée, puis la réponse « Pas disponible » la rend
  `file_complete`. C'est le comportement actuel derrière un apporteur.

### 5.4 Déploiement

Aucune migration. Le worker n'exécute que `passerFileAttente` / `passerPrisesEnCharge` (changements
5.2-4 et 5.2-5, en lecture seule, tolérants). Pendant la fenêtre app↔worker, dans un sens ou dans
l'autre :

- **Ancien worker** : le rang 2 derrière une prise en charge n'est pas encore informé, comme
  aujourd'hui. Il le sera au premier passage du nouveau worker.
- **Nouvelle app avec ancien worker** : une prolongation Société peut encore être refusée à tort si
  une déclaration postérieure est en suspens. Fenêtre ≤ 1 passage quotidien.

C'est acceptable : aucune donnée n'est perdue, et aucune déclaration n'est validée à tort, puisque
5.2-3 est côté app.

## 6. Résumé pour décision

| Question | Réponse |
|----------|---------|
| Le contrat impose-t-il la file derrière la Société ? | **Oui** : art. 3.5, l. 213 (même effet quel que soit l'occupant) et l. 214 (la fin de la prise en charge Société ouvre la fenêtre du premier rang) |
| Le refus actuel est-il conforme ? | **Non**, et c'est un indice sur l'occupant |
| La file existe-t-elle ? | Oui. Seule la création de la déclaration manque ; console, mise en file et ouverture du premier rang gèrent déjà la Société |
| Fin de prise en charge : premier rang ? | Correct (repos de 30 jours compris, 15 jours protégés) |
| Fin de prise en charge : rang suivant ? | **Trou** : `avoirEuUneFinDOccupationDepuisLEcartement` ignore la Société |
| Migration ? | Non |
| Risque à ne pas oublier | Retirer le refus SANS 5.2-3 permettrait de valider une déclaration postérieure contre la Société |
