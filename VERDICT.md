# Verdict de relecture — PR #4167 (gestes de l'équipe sur une demande)

- **Tête relue** : `59788b0cf356ee49b61e4f0125fb1a97c017c7a8` (branche `claude/console-gestes-equipe`)
- **Base** : `main` = `69c85d2239` (= base de fusion : la branche est à jour de `main`)
- **Angle** : exactitude, droits, concurrence, données. Relecture seule, la PR n'a pas été modifiée.

## Verdict : **BON AVEC RÉSERVES**

Le cœur est sain et vérifié par l'exécution : contrôle d'accès dans l'ordre annoncé, transaction Serializable relancée avec
verrou en première requête, reprise atomique (prise en charge dans la même transaction), aucun double vainqueur face aux
gestes de l'apporteur ou à l'échéance. Les réserves portent sur deux messages inexacts, une colonne `siren` laissée vide
par l'ajout du SIRET (conséquences d'affichage seulement, vérifiées) et un rejeu d'exclusion rendu comme un refus. Rien de
bloquant pour la sécurité ou l'intégrité des données.

## Ce qui a été exécuté (Postgres 16 réel, migrations appliquées)

| Contrôle                                                                                         | Résultat        |
| ------------------------------------------------------------------------------------------------ | --------------- |
| `tsc --noEmit` (projet entier, tête fusionnée)                                                   | **0 erreur**    |
| `tests/integration/apporteurs/gestes-equipe-postgres.spec.ts`                                    | **24/24**       |
| Unitaires touchés (gestes-equipe, écrivains de l'échéance, GestesDemande, fiche, « À relancer ») | **53/53**       |
| Banc de relecture jetable (non commité), 20 tours par duel, sur Postgres                         | voir ci-dessous |

Duels simultanés (banc de relecture) :

- **reprise équipe ∥ contact noté par l'apporteur** (`appel-gestes.ts`) : 13 contacts gagnants / 7 reprises gagnantes,
  jamais les deux. Contact gagnant : `repriseAt` vide, aucune prise en charge. Reprise gagnante : `appelContactId` vide,
  une prise en charge, l'apporteur reçoit `reprise_equipe`.
- **reprise équipe ∥ passage de l'échéance** (`echeance-appel.ts`) : 17 / 3, toujours **une seule** prise en charge,
  état `echue`, motif de reprise de celui qui a gagné.
- **reprise équipe ∥ prise d'option par l'apporteur** : jamais une option `option`/`essai` vivante sur une ligne reprise
  (quand la prise passe d'abord, la reprise la clôt ensuite, ce qui est le comportement voulu).

## Mutations ciblées (4/4 tuées)

| #   | Mutation dans `src/server/equipe/demandes/gestes-equipe.ts` | Tuée par                                                                |
| --- | ----------------------------------------------------------- | ----------------------------------------------------------------------- |
| M1  | retrait du refus « contact déjà noté » (l. 315)             | intégration : refus `contact_deja_note`                                 |
| M2  | reprise sans sortie de l'état `option` (l. 330)             | intégration ×2 (état échu, place libérée) + test statique des écrivains |
| M3  | SIRET sans contrôle d'une autre demande en cours (l. 424)   | intégration : `autre_demande`                                           |
| M4  | interrupteur illisible traité comme ouvert (l. 179)         | unitaires ×3 (« éteint ou en panne = refus ») + intégration             |

## Points vérifiés conformes

- **Droits** : session puis rôle `admin`/`super_admin` (`gestes-equipe.ts:172-182`), même liste que la lecture de la fiche
  (`roles-echanges.ts`) ; interrupteur `equipe.console_appels` relu à chaque geste côté serveur
  (`actions/equipe/gestes-equipe.ts:28`), éteint ou illisible = refus ; validation zod stricte ensuite.
- **Transaction** : `verrouillerDemande` en première requête (SIREN triés puis demande), heure relue dans la fonction
  relancée (`:242`), SIREN relu sous verrou avec abandon borné, écritures par `updateMany` conditionnel.
- **Reprise** : refuse un autre régime, un contact noté, une reprise existante, un client déjà rappelé, une demande effacée ;
  passe l'état à `echue` (libère l'index unique) et crée la prise en charge dans la même transaction (une panne de la prise
  en charge n'écrit rien : test d'intégration dédié).
- **Exclusion** : n'écrit qu'une fois (`campagneExclueAt: null` dans le `where`), garde le motif d'une opposition ou d'un
  effacement antérieur.
- **Traces et journaux** : identifiants et codes fermés seulement (`demandeId`, motif, origine) ; le journal d'erreur ne porte
  que le code (`:166-168`). Aucun SIRET, nom ou texte libre.
- **Interrupteur éteint** : la fiche ne lit ni ne rend le bloc ; « À relancer » répond déjà 404 sur `main`. Seul écart avec
  `main` : **une lecture de l'interrupteur** en plus sur la fiche (`[id]/page.tsx:66`), inévitable.
- **Fusion avec `main`** : les fichiers communs à #4132 et #4149 (`appel-gestes.ts`, `appel-reservation.ts`, e2e 27) sont
  **identiques à `main`** ; `a-relancer/page.tsx` et sa spec ne diffèrent de `main` que par les ajouts de cette PR.

## Constats

### 1. Reprise sans SIREN : le message annonce une entreprise « déjà réservée ou suivie » (inexact)

- **Où** : `src/server/equipe/demandes/gestes-equipe.ts:337` et `:366-368`.
- **Scénario** : demande `appel_v4` sans SIREN ni SIRET ; « Reprendre ». La prise en charge n'est pas tentée
  (`siren === null`), `priseEnCharge` vaut faux, et l'écran dit « elle est déjà réservée ou suivie », ce qui est faux.
- **Correctif** : distinguer le cas sans SIREN (« Demande reprise. Aucune entreprise identifiée : ajoutez le SIRET. ») ;
  test d'intégration du message.

### 2. SIRET d'une autre entreprise : refus sous le message « doit avoir 14 chiffres »

- **Où** : `gestes-equipe.ts:402` (code `siret_invalide`, message `:84`).
- **Scénario** : demande portant le SIREN A ; l'équipe saisit un SIRET valide de l'entreprise B. Refus correct, mais le
  message parle de forme alors que la saisie a 14 chiffres et une clé juste ; le champ est marqué invalide.
- **Correctif** : code dédié (ex. `autre_entreprise`, « Ce SIRET n'appartient pas à l'entreprise de la demande »).

### 3. L'ajout du SIRET n'écrit pas la colonne `siren` (conséquences d'affichage, vérifiées)

- **Où** : `gestes-equipe.ts:448` (`data: { siret, siretOrigine }`). La création des demandes, elle, écrit les deux
  (`enregistrer.ts:185`).
- **Exécuté** : SIRET ajouté sur une demande sans SIREN → `siren` reste `null`.
- **Lecteurs recherchés** :
  - sans conséquence : `a-relancer.ts:188` (repli sur le SIRET), `optionAppelOccupe` (repli `startsWith`), la reprise
    elle-même (`:233`) ; l'échéance (`echeance-appel.ts:218`, `:384`) ne peut pas rencontrer ce cas, une offre ne se pose
    jamais sans SIREN (`garde.ts:289`) ; verrous : `appel-gestes.ts:264` ne prend que la colonne `siren`, mais les deux
    côtés prennent le verrou de la demande, donc les gestes restent sérialisés (duels ci-dessus) ;
  - **conséquences visibles** : la fiche ne liste pas les demandes antérieures de la même entreprise
    (`console.ts:758`) ; la file d'appels regroupe par nom au lieu du SIREN (`file-appels.ts:208`) ; l'espace de
    l'apporteur ne montre pas les faits de l'entreprise malgré l'origine `equipe` (`lecture.ts:50-54`).
- **Correctif** : dans le même `updateMany`, écrire `siren: sirenNeuf` quand la colonne est vide (condition
  `OR: [{ siren: null }, { siren: sirenNeuf }]`) ; ajouter le cas au test d'intégration.

### 4. Exclusion rejouée : rendue comme un refus

- **Où** : `gestes-equipe.ts:485` et `:494`.
- **Scénario** : double clic, ou deux membres de l'équipe en même temps : le second reçoit une alerte (focus déplacé)
  « déjà retirée des relances », alors que l'état voulu est atteint. L'ajout du SIRET rejoué rend, lui, un succès `deja`.
- **Correctif** : si `campagneExclueMotif === "equipe"`, rendre `{ ok: true, deja: true }` ; garder le refus pour une
  exclusion d'un autre motif.

### 5. (faible) Exclusion par l'équipe puis opposition notée : le motif de campagne reste « equipe »

- **Où** : interaction avec `appel-equipe.ts:470-483` (code de `main`), rendue courante par ce geste.
- **Scénario** : « Ne plus relancer », puis un appel note une opposition : le motif de la ligne n'est pas remplacé et la
  trace le nomme « autre ». L'opposition de l'adresse est posée à part (`poserOpposition`) : aucune relance ne repart.
- **Correctif** : à trancher (laisser l'opposition primer sur un motif `equipe`).

### 6. À trancher

- La reprise reste possible après un appel **de l'équipe** noté (`rappelAxionAt`) ; l'ancienne reprise
  (`actions/equipe/demandes.ts:146`) le refusait. Probablement voulu (l'équipe reprend son propre dossier), à confirmer.
- Le refus `deja_suivie` de l'ajout du SIRET ne regarde que les présentations d'apporteurs
  (`perimetreOccupeParPresentation`, `:434`), pas les prises en charge de la Société ni les réservations.

## Non vérifié

- Rendu réel dans un navigateur (bloc « Appel », focus et annonces), CI de la PR, build Next et poids du bundle.
- Duels avec `noterEssaiAppel`, la prolongation et la correction de ligne (seuls contact, prise et échéance ont été
  joués) ; concurrence avec l'effacement RGPD.
- Comportement avec plusieurs instances de l'application (un seul processus Node en relecture).
