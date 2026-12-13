# Apporteurs : corriger la chaîne challenge → prime (défauts C1, C2, C3, C4, C6, C8)

Plan de conception du 5 décembre 2026. **Aucun code dans cette branche** : ce fichier est le seul
livrable. Lecture du code faite sur `origin/main` au commit `bcfb51b8`.

Source : § 9 de `docs/plans/apporteurs-challenge-annonce-et-affiche.md` (branche
`docs/challenge-annonce-affiche`). Ce plan reprend six de ses défauts, les vérifie un par un dans le
code, et donne les fiches pour les corriger. Les autres (C5, C7, C9 à C17) restent dans ce plan-là.

Abréviations : `AR/` = `src/features/apporteurs-reseau/` ; `ADM/` =
`src/app/[locale]/(admin)/[adminPrefix]/apporteurs/` ; `T/` = `AR/__tests__/`.

---

## 1. Ce qu'il faut retenir

1. **Les six défauts sont réels.** C1, C2, C3, C6 et C8 sont des erreurs franches. C4 est réel
   en trois morceaux, dont deux (case « Journée IA » non cochée, facture sans devis) sont **la
   même règle que celle des commissions** : on ne les « corrige » pas en comptant autrement, on
   les rend visibles par une alerte (§ 3).
2. **Aucune migration.** Le statut `reprise` d'une prime est déjà permis par la contrainte de la
   table (`prisma/migrations/20261128202000_apporteurs_challenges_primes/migration.sql:21`).
   Tout le reste tient dans le code et dans des champs JSON déjà là.
3. **Aucune donnée effacée.** Une prime n'est jamais supprimée ; une commission n'est jamais
   supprimée ; une valeur remplacée est d'abord écrite au journal d'audit.
4. **La reprise d'une prime suit la règle des commissions, sans invention** (décision du 25/11,
   en tête de `AR/avoir-client.ts`) : pas encore facturée → annulée ; facturée mais pas virée →
   retenue par un avoir d'autofacture ; déjà virée → reprise sur la prochaine autofacture, dans
   les 24 mois. Une prime est un tout : elle est due ou elle ne l'est pas, donc sa reprise est
   **totale** (le « avoir total = commission reprise »). Le **prorata** s'applique là où il a un
   sens : au **nombre de Journées** d'une commande partiellement remboursée (C4 a).
5. **L'échéance n'est pas seulement le 1er janvier.** Le constat de décembre commence le 1er
   janvier 2027, mais la vraie date couperet est **le lendemain de la date limite de paiement** :
   après ce jour, le code actuel ne crée plus aucune prime, même si l'interrupteur s'allume plus
   tard (C3). La fiche F1 (rattrapage) supprime ce couperet : c'est la **première** à livrer.
6. **Recommandation** : ne pas allumer `APPORTEUR_CHALLENGES_PRIMES_ENABLED` avant
   l'atterrissage des PR 1 à 4 (§ 6). Grâce à F1, attendre ne fait perdre aucune prime.

---

## 2. Vérification des défauts dans le code

| #    | Verdict                               | Ce que fait le code aujourd'hui                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Preuve                                                                                                                                               |
| ---- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1   | **Réel**                              | Quand le recompte d'une prime validée retombe sous le seuil, le constat la passe à `a_reprendre` et envoie une alerte « Confirmer la reprise dans la console ». **Aucun écran ne le permet** : la page des primes n'affiche de boutons que pour `a_valider`. Rien n'écrit jamais `reprise`. La commission de la prime n'est **ni suspendue ni annulée** : elle part en autofacture et en virement comme si de rien n'était. De plus, une prime `a_reprendre` ne revient jamais à `validee` si le compte remonte.                                              | `AR/challenge-constat.ts:346-360` ; `ADM/challenges/[id]/primes/page.tsx:158-160` ; aucun `statut: "reprise"` écrit sur `challengePrime` dans `src/` |
| C2   | **Réel**                              | Le constat ne lit que les challenges `publie`. La validation refuse un challenge non publié avec le message « Prime introuvable ». Archiver un challenge **après** la fin du mois arrête donc tout : création, recompte, reprise et validation. L'écran affirme pourtant « Les droits déjà nés restent acquis ». Aucun moyen de désarchiver.                                                                                                                                                                                                                  | `AR/challenge-constat.ts:222` ; `AR/actions-primes-console.ts:165-166` ; `ADM/challenges/[id]/page.tsx:164` ; `AR/challenge-donnees.ts:435-442`      |
| C3   | **Réel**                              | Une prime ne se crée qu'entre le lendemain de la fin et le **lendemain de la date limite de paiement**. Le passage tourne à 7 h UTC. Un paiement du dernier jour saisi après le passage du lendemain, ou un interrupteur allumé après ce jour : la prime n'est jamais créée, sans alerte. L'alerte d'échec dit « il faut relancer le passage à la main » : **aucun outil** ne le permet (ni écran, ni workflow, ni script). Par ailleurs, une collision d'unicité (deux constats en même temps) déclenche une alerte trompeuse « prime refusée par la base ». | `AR/challenge-regles.ts:391-397` ; `AR/challenge-constat.ts:229-231,252,286,304-316` ; `AR/constat-primes-etape.ts:6-8`                              |
| C4 a | **Réel**                              | Le nombre de Journées vient des **lignes du devis**, jamais des avoirs. Un devis de 3 Journées dont une est remboursée compte toujours 3 (seul le test « net > 0 » regarde l'argent). Le règlement type dit pourtant « une Journée remboursée ne compte plus ».                                                                                                                                                                                                                                                                                               | `AR/challenge-constat.ts:163-168` ; `AR/challenge-regles.ts:375-386`                                                                                 |
| C4 b | **Réel, mais c'est la règle commune** | Seuls les devis dont la case `journeeIa` est cochée comptent. Une Journée vendue sans la case ne compte pas. **Les commissions suivent la même case** (`AR/passage-quotidien.ts:1442-1451`) : compter autrement pour le challenge créerait deux vérités.                                                                                                                                                                                                                                                                                                      | `AR/challenge-constat.ts:112-115`                                                                                                                    |
| C4 c | **Réel, mais c'est la règle commune** | Une facture sans devis ne compte jamais (`devisIds` vide → rien). Les commissions la traitent comme une commande à part entière (`AR/commandes.ts:107`), mais sans devis il n'y a pas de case `journeeIa` : la commission ne la traite pas non plus comme une Journée IA.                                                                                                                                                                                                                                                                                     | `AR/challenge-constat.ts:110-111,150-151`                                                                                                            |
| C6   | **Réel**                              | Pour une commande en plusieurs factures (acompte + solde), la preuve retient la **première** facture, alors que la commission est rangée sous la **dernière** (`factureCleId`). Le contrôle de litige cherche une commission sur les factures des preuves : il ne la trouve jamais. Une prime se valide donc malgré une contestation du client.                                                                                                                                                                                                               | `AR/challenge-constat.ts:159-172` ; `AR/commandes.ts:22,125` ; `AR/actions-primes-console.ts:204-214`                                                |
| C8   | **Réel**                              | La validation vérifie le contrat au **jour d'atteinte enregistré** (`prime.atteintLe`), pas à celui du recompte qu'elle vient de faire. Après la fenêtre de constat, ce jour enregistré n'est plus mis à jour. Si un avoir déplace le jour d'atteinte (par exemple après une résiliation), le contrôle porte sur un jour faux. La prime validée garde aussi des preuves périmées.                                                                                                                                                                             | `AR/actions-primes-console.ts:180,191-201` ; `AR/challenge-constat.ts:286,301-303`                                                                   |

Deux constats de plus, trouvés en lisant :

- **La console peut lever n'importe quelle suspension** (`AR/litige.ts:157-200`). Si F3
  suspend la commission d'une prime à reprendre, il faut qu'un clic de « levée » ne la remette
  pas en paiement par erreur. Traité dans F3.
- **Le délai « 24 mois » de la reprise** (`AR/resiliation.ts:727-753`) court de la date de
  l'annulation. Pour une prime, la date à retenir est celle du premier recompte sous le seuil
  (jour où le constat écrit `a_reprendre`). Traité dans F4.

---

## 3. Règles de conception

1. **Tests d'abord.** Chaque fiche commence par écrire ses tests, les lance, constate qu'ils
   échouent pour la bonne raison, puis code. Le faux Prisma existant
   `T/challenge-constat-faux.ts` sert de base ; l'étendre plutôt qu'en créer un second.
2. **Rien ne disparaît.** Aucun `delete`, aucun `deleteMany`. Une valeur remplacée (jour
   d'atteinte, preuves, nombre de Journées) est écrite au journal d'audit **avant** la mise à jour.
   Une prime abandonnée garde sa ligne. Un test de chaque fiche vérifie qu'aucune ligne n'a
   disparu du faux.
3. **Une seule règle pour l'argent.** La reprise d'une prime réutilise les fonctions déjà en
   service : `annulerCommission` (`AR/ajustement.ts:349`), `retenir` (`AR/manquement.ts:103`),
   `enregistrerReprise` (`AR/resiliation.ts:771`). Aucun calcul d'avoir réécrit.
4. **Aucune nouvelle valeur d'énumération, aucun nouveau gabarit d'e-mail.** Le worker et l'app
   n'ont donc pas de contrat nouveau à tenir pendant la fenêtre de mise en ligne (cf. `AGENTS.md`,
   « deux conteneurs, deux vitesses »). Les seules nouveautés partagées sont deux **préfixes de
   texte** (§ 4) : le worker ne fait que les écrire, l'app que les lire, et un ancien code les
   ignore sans dommage.
5. **Pas de rétroactivité silencieuse.** Une règle de comptage qui change (F5) peut faire
   retomber une prime `a_valider` sous le seuil : c'est le circuit existant (refus automatique
   motivé + alerte), rien de nouveau. Une prime **validée** qui retombe passe à `a_reprendre`,
   jamais directement à `reprise` : un humain confirme toujours.
6. **Le rôle le plus élevé seul** (`peutEngager(role, "valider_prime")`) pour tout geste qui fait
   bouger de l'argent : confirmer une reprise, garder une prime, relancer un constat.

---

## 4. Valeurs partagées (à poser une fois, dans `AR/challenge-regles.ts`)

| Nom                                | Valeur                   | Rôle                                                                                                                            |
| ---------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `PREFIXE_MOTIF_PRIME_A_REPRENDRE`  | `"[prime à reprendre]"`  | Début du `litigeMotif` posé par le constat sur la commission d'une prime à reprendre. Seul ce préfixe est levé automatiquement. |
| `PREFIXE_MOTIF_REPRISE_ABANDONNEE` | `"[reprise abandonnée]"` | Début du `motif` d'une prime remise à `validee` par le dirigeant : le constat ne la repasse plus à `a_reprendre`.               |
| `DELAI_RATTRAPAGE_JOURS`           | `60` (question Q2)       | Jours après la date limite de paiement pendant lesquels une prime peut encore être créée.                                       |

Un test vérifie que les deux préfixes ne sont jamais vides et ne commencent pas comme
`PREFIXE_MOTIF_COMMANDE_NON_SOLDEE` (`AR/commandes.ts:61`), pour qu'aucune levée automatique
n'en touche une autre.

---

## 5. Fiches d'exécution

Chaque fiche est autonome : un exécutant (Sonnet) la lit seule, avec les fichiers cités. Ordre
dans chaque fiche : **tests → code → `pnpm vitest run <fichiers>` → `pnpm typecheck` → `pnpm lint`.**

### F1 — Rattrapage du constat (C3) · worker + app · priorité 1

**But.** Une prime due n'est jamais perdue parce qu'un passage a été manqué.

Tests à écrire d'abord (`T/challenge-constat-rattrapage.spec.ts`, sur le faux existant) :

1. Paiement intégral daté du dernier jour permis, saisi en base **après** le passage du
   lendemain : le passage du surlendemain crée la prime `a_valider`.
2. Interrupteur allumé 20 jours après la date limite : le premier passage crée les primes dues.
3. Toute prime créée **après** le lendemain de la date limite déclenche une alerte
   `challenge_prime_rattrapage` (une seule par prime, clé `challenge-prime-rattrapage:<primeId>`).
4. Au-delà de `DELAI_RATTRAPAGE_JOURS` : aucune création, une alerte unique
   `challenge_rattrapage_clos:<challengeId>` le premier jour après le délai.
5. Une Journée payée **après** la date limite ne compte toujours pas (la règle publiée ne bouge
   pas : seul le moment du constat change).
6. Deux constats simultanés : une seule prime, **aucune** alerte « refusée par la base » (P2002
   = déjà créée, on passe).
7. `relancerConstat(challengeId)` refuse sans le rôle `valider_prime`, refuse si l'interrupteur
   est éteint, et ne traite que le challenge demandé.

Code :

- `AR/challenge-regles.ts` : nouvelle fonction pure `fenetreDeCreation(c, aujourdhui)` =
  `aujourdhui > finLe && aujourdhui <= lendemain(paiementJusquAu ?? finLe) + DELAI_RATTRAPAGE_JOURS`.
  Garder `fenetreDeConstat` telle quelle (elle sert encore à dire « en retard » ou non).
- `AR/challenge-constat.ts` : la création lit `fenetreDeCreation` ; si la création a lieu hors
  `fenetreDeConstat`, alerte `challenge_prime_rattrapage`. Dans le `catch` de création, une
  erreur `P2002` est ignorée sans alerte. Ajouter un paramètre facultatif
  `{ challengeId?: string }` à `constaterChallenges` pour ne traiter qu'un challenge.
- Message de l'alerte d'échec (ligne 252) : remplacer « il faut relancer le passage à la main »
  par « utilisez le bouton « Relancer le constat » sur la page des primes du challenge ».
- Nouvelle action `relancerConstatAction` dans `AR/actions-primes-console.ts` : mêmes gardes que
  `sessionPrime()`, appelle `constaterChallenges(new Date(), { challengeId })`, trace
  `challenge.constat_relance` au journal, revient sur la page avec « Constat relancé : N
  prime(s) créée(s). ». `challenge-constat.ts` n'a pas de `server-only` : il s'appelle depuis
  l'app sans changement.
- `ADM/challenges/[id]/primes/page.tsx` : un bouton « Relancer le constat », visible au rôle le
  plus élevé, seulement si la fin du challenge est passée.

### F2 — Challenge archivé (C2) · worker + app

**But.** Archiver cache le challenge aux apporteurs, sans retirer un droit déjà né.

Décision proposée (question Q3) : un challenge archivé **après son premier jour** continue
d'être constaté, recompté, validé et repris ; seules comptent les Journées facturées **au plus
tard le jour de l'archivage** (jour de Paris de `archiveAt`). Un challenge archivé avant son
premier jour n'a rien fait naître : il est ignoré.

Tests d'abord (`T/challenge-archive-garde-les-droits.spec.ts`) :

1. Archivé le 5 janvier, après un mois complet : primes créées et validables comme s'il était
   publié.
2. Archivé le 15 du mois : une Journée facturée le 14 compte, une du 16 ne compte pas.
3. Archivé avant `debutLe` : aucune prime, aucune alerte.
4. Prime `validee` d'un challenge archivé qui retombe sous le seuil → `a_reprendre` (le
   recompte continue).
5. `validerPrime` sur un challenge archivé après son début : accepté ; avant son début : refus
   avec le **nouveau** code `challenge_annule` et le message « Ce challenge a été archivé avant
   de commencer : aucune prime n'est due. » (plus jamais « Prime introuvable »).

Code :

- `AR/challenge-regles.ts` : fonction pure `finEffective(c)` = `min(finLe, jourParis(archiveAt))`
  si archivé, sinon `finLe` ; `challengeConstatable(c)` = publié, ou archivé avec
  `jourParis(archiveAt) >= debutLe`.
- `AR/challenge-constat.ts:222` : lire `statut in ["publie", "archive"]` puis filtrer par
  `challengeConstatable` ; `Periode.finLe` = `finEffective`. Faire de même dans `recompterPrime`
  (lui passer `archiveAt`). **La fenêtre de constat reste calculée sur le `finLe` publié** (la
  date limite de paiement ne bouge pas).
- `AR/actions-primes-console.ts:166` : remplacer le test `statut !== "publie"` par
  `challengeConstatable`. Ajouter `challenge_annule` à `CodeErreurPrime` et `MESSAGES`.
- `ADM/challenges/[id]/page.tsx:164` : le texte devient « Ce challenge est archivé : il n'est
  plus visible des apporteurs. Les Journées facturées jusqu'au <jour> inclus comptent encore ;
  les primes nées restent dues. »
- Aucun désarchivage (hors sujet ; le besoin disparaît avec cette fiche).

### F3 — Geler l'argent d'une prime à reprendre (C1, côté worker)

**But.** Entre le passage à `a_reprendre` et la décision du dirigeant, la commission de la prime
ne part ni en autofacture ni en virement.

Tests d'abord (`T/challenge-a-reprendre-gele-la-commission.spec.ts`) :

1. Prime `validee`, commission `due` non facturée, recompte sous le seuil → prime
   `a_reprendre` **et** commission suspendue (`litigeDepuis` posé, `litigeMotif` commence par
   `PREFIXE_MOTIF_PRIME_A_REPRENDRE`).
2. Commission déjà sous une contestation saisie à la main : rien n'est écrasé.
3. Commission `versee` : rien n'est suspendu (rien à geler), la prime passe à `a_reprendre`.
4. Le compte remonte au-dessus du seuil (client qui repaie) avant toute décision → prime remise
   à `validee`, suspension **automatique** levée, ancienne valeur tracée ; une suspension saisie
   à la main n'est jamais levée.
5. Prime `validee` dont le motif commence par `PREFIXE_MOTIF_REPRISE_ABANDONNEE` : le constat ne
   la repasse jamais à `a_reprendre`.
6. `leverSuspension` de `AR/litige.ts` refuse une suspension dont le motif commence par
   `PREFIXE_MOTIF_PRIME_A_REPRENDRE`, avec « Cette commission attend la décision sur la reprise
   de la prime : décidez sur la page des primes du challenge. »
7. Aucune ligne supprimée ; l'autofacture d'essai (faux de `facturation.ts`) n'emporte pas la
   commission suspendue (elle lit déjà `horsLitige()`).

Code :

- `AR/challenge-constat.ts:346-360` : dans la branche `validee → a_reprendre`, suspendre la
  commission `prime.commissionId` si son statut est `a_qualifier`, `due` ou
  `en_attente_vigilance` et `litigeDepuis` est vide (`updateMany` conditionnel, comme
  `suspendre` dans `AR/avoir-client.ts:721`). Garder la même alerte, compléter son texte :
  « La commission de la prime est gelée en attendant votre décision. »
- Même boucle : traiter aussi `a_reprendre` dont le recompte remonte (test 4), et sauter les
  `validee` au motif `PREFIXE_MOTIF_REPRISE_ABANDONNEE` (test 5).
- `AR/litige.ts` (`leverSuspension`) : refus du test 6.

### F4 — Confirmer la reprise, ou garder la prime (C1, côté console)

**But.** Le dirigeant tranche chaque prime `a_reprendre` en un clic, et l'argent suit la règle
des commissions.

Tests d'abord (`T/reprise-prime-un-clic.spec.ts`, sur le modèle de
`T/valider-prime-un-clic.spec.ts`) :

1. Commission pas encore facturée → `annulerCommission` appelée ; prime `reprise`, motif écrit,
   `decideePar`/`decideeAt` posés.
2. Commission facturée, pas virée → `retenir` appelée (avoir d'autofacture du montant entier) ;
   prime `reprise`.
3. Commission virée → `enregistrerReprise` du **montant entier** de la prime, `annulationLe` =
   jour du passage à `a_reprendre` (lu au journal d'audit ou, à défaut, `majAt`) ; prime
   `reprise`.
4. Plus de 24 mois depuis ce jour : refus avec le message de `verifierReprise`, prime inchangée.
5. Le recompte est **au-dessus** du seuil au moment du clic : refus « Le compte a remonté : la
   prime est de nouveau due. » (le passage suivant la remettra à `validee`).
6. Double clic : une seule annulation / retenue / reprise (verrou `reprise:<commissionId>` déjà
   pris par `enregistrerReprise` ; pour les deux autres cas, `updateMany` conditionnel sur
   `statut: "a_reprendre"`).
7. « Garder la prime » : motif obligatoire (3 à 300 caractères), prime remise à `validee`, motif
   `"[reprise abandonnée] " + motif`, suspension automatique levée, trace au journal.
8. Sans le rôle `valider_prime` : refus, rien n'est écrit.
9. L'apporteur est prévenu par les e-mails **déjà existants** de l'ajustement (annulation,
   retenue, reprise : `prevenirAjustement` / `prevenirRetenue` de `AR/avoir-client.ts`), jamais
   par un nouveau gabarit. Si la fonction n'est pas exportée, l'exporter sans la modifier.

Code :

- `AR/actions-primes-console.ts` : `confirmerReprisePrime(id, motif)` et
  `garderPrime(id, motif)`, plus leurs actions de formulaire. Ordre : session → prime
  `a_reprendre` → recompte (`recompterPrime`, avec F2) → choix du cas selon la commission lue →
  appel de la fonction existante → si elle réussit, `updateMany({ where: { id, statut:
"a_reprendre" }, data: { statut: "reprise", motif, decideePar, decideeAt } })` → trace. Si la
  fonction existante échoue, la prime reste `a_reprendre` et le message d'échec est affiché tel
  quel.
- `ADM/challenges/[id]/primes/page.tsx` : pour une ligne `a_reprendre`, deux formulaires
  « Confirmer la reprise » et « Garder la prime », chacun avec son champ motif. Texte au-dessus
  du tableau : « Une prime « à reprendre » a sa commission gelée. Confirmer la reprise
  l'annule, la retient ou la déduit de la prochaine autofacture, selon qu'elle a été facturée
  ou virée. »
- Libellé `reprise` à ajouter dans les tables de statut de la page (« Reprise », ton neutre).

### F5 — Compter les Journées au prorata de l'argent gardé (C4 a) · worker + app

**But.** « Une Journée remboursée ne compte plus » devient vrai, avec la même logique que la
commission (« la commission suit l'argent gardé »).

Règle (question Q4) : Journées comptées = Journées du devis × (net / brut) de la commande,
**arrondi à l'entier le plus proche, une moitié pile vers le bas**. Calcul en entiers, sans
virgule : `Math.floor((2 * journees * net + brut - 1) / (2 * brut))`. Les avoirs marqués
« geste commercial » sont **exclus** du net, comme dans `AR/avoir-client.ts` (`horsGesteCommercial`) :
un prix réduit compte toujours (règle déjà écrite dans `journeeCompte`).

Tests d'abord (`T/challenge-journees-au-prorata.spec.ts` + cas purs dans
`T/challenge-regles.spec.ts`) :

| Devis       | Avoir                    | Journées comptées                             |
| ----------- | ------------------------ | --------------------------------------------- |
| 3 Journées  | 1 remboursée (1/3)       | 2                                             |
| 1 Journée   | 10 %                     | 1                                             |
| 1 Journée   | 50 %                     | 0                                             |
| 2 Journées  | 25 %                     | 1 (2 × 0,75 = 1,5 : moitié pile, vers le bas) |
| 10 Journées | geste commercial de 30 % | 10                                            |
| 3 Journées  | tout remboursé           | 0 (et la commande ne compte pas)              |

Code :

- `AR/challenge-regles.ts` : fonction pure `journeesAuProrata(journees, netCents, brutCents)`.
- `AR/challenge-constat.ts:131-167` : filtrer `avoirsLus` par `horsGesteCommercial()` ;
  `netDeLaCommande` rend déjà `brutCents` : appliquer `journeesAuProrata`, puis `continue` si
  le résultat vaut 0.
- La preuve garde le nombre **compté** ; ajouter dans la preuve `journeesDevis` (nombre avant
  prorata). Champ JSON en plus : les anciennes preuves sans ce champ restent lisibles (test).

### F6 — Rendre visibles les Journées qui ne comptent pas (C4 b, C4 c) · worker

**But.** Ne rien compter d'autre que ce que la commission compte, mais ne plus perdre une
Journée en silence.

Tests d'abord (`T/challenge-journee-non-reconnue-alerte.spec.ts`) :

1. Commission d'un apporteur, devis **non coché** dont une ligne est une Journée IA
   (`estLigneJourneeIa`, à exporter de `AR/regles.ts`), facturé pendant un challenge publié ou
   archivé (F2) → une alerte `challenge_journee_case_non_cochee:<devisId>`, une seule fois.
2. Commission sur une facture **sans devis** dont une ligne est une Journée IA → une alerte
   `challenge_journee_sans_devis:<factureId>`, une seule fois.
3. Aucun de ces deux cas ne compte une Journée (le total ne bouge pas).
4. Hors période d'un challenge : aucune alerte.

Code : dans `lireJournees`, collecter ces deux cas au lieu de `continue` en silence, et les
alerter dans `constaterChallenges` (étape existante, aucun nouveau passage). Texte : « Une
Journée IA facturée pendant un challenge n'est pas comptée : la case « Journée IA » du devis
n'est pas cochée (ou la facture n'a pas de devis). Elle ne compte ni pour la commission Journée
IA ni pour le challenge. À corriger sur le devis si c'est une erreur. »

### F7 — Le contrôle de litige regarde la bonne facture (C6) · app

Tests d'abord (ajouts dans `T/valider-prime-un-clic.spec.ts`) :

1. Commande en deux factures (acompte, solde), commission sous le solde, contestation posée
   sur cette commission → validation refusée `litige`.
2. Même cas sans contestation → validation acceptée.
3. Contestation sur la commission d'une **autre** commande du même apporteur, hors preuves →
   pas de refus.

Code :

- `PreuveJournee` (`AR/challenge-constat.ts:32`) : champ en plus `factureCleId` = la facture qui
  porte la commission (`c.factureId`, ligne 149). La preuve affichée garde la première facture.
- `AR/actions-primes-console.ts:204` : chercher les litiges sur
  `preuves.map(p => p.factureCleId ?? p.factureId)`. Le repli sert aux preuves écrites avant
  ce changement (test dédié).

### F8 — Le contrat se vérifie au jour du recompte (C8) · app

Tests d'abord (ajouts dans `T/valider-prime-un-clic.spec.ts`) :

1. Jour enregistré le 10, recompte qui donne le 18, contrat résilié le 15 → refus `contrat`.
2. Jour enregistré le 18, recompte qui donne le 10, contrat signé le 12 → refus `contrat` ;
   signé le 9 → accepté.
3. À la validation, la prime reçoit `atteintLe`, `nbJournees` et `preuves` **du recompte**,
   dans la même transaction ; les anciennes valeurs sont écrites dans la trace
   `challenge_prime.validee` (`avant: { atteintLe, nbJournees, preuves }`).

Code : `AR/actions-primes-console.ts:180` lit `recompte.atteintLe` (le recompte passe donc
**avant** le contrôle de contrat : déplacer les lignes 190-201 au-dessus de 180) ; le
`updateMany` de la ligne 246 écrit aussi les trois champs du recompte.

---

## 6. Ordre des PR et mise en ligne

| PR  | Fiches       | Côté                            | Condition                                                                                                                                                                      |
| --- | ------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | F1 + F2      | worker + app                    | aucune. **À fusionner avant le lendemain de la date limite de paiement du challenge de décembre**, sinon F1 ne peut rien rattraper au-delà de 60 jours.                        |
| 2   | F5 + F7 + F8 | worker + app                    | après PR 1 (F5 et F7 touchent la lecture du constat que F2 modifie).                                                                                                           |
| 3   | F3           | worker (+ `litige.ts` côté app) | après PR 1.                                                                                                                                                                    |
| 4   | F4           | app                             | **après l'atterrissage de PR 3** (créneau suivant) : la console doit trouver des commissions déjà gelées. F4 sait quand même traiter une commission non gelée (ancien worker). |
| 5   | F6           | worker                          | indépendante, après PR 2.                                                                                                                                                      |

Pendant la fenêtre où worker et app n'ont pas la même version : aucune valeur d'énumération
nouvelle, aucun gabarit nouveau, aucune colonne nouvelle. Un ancien worker ignore les préfixes ;
une ancienne app affiche une prime `reprise` sans libellé (le libellé arrive en PR 4, en même
temps que le seul code qui écrit `reprise`).

**Allumage** de `APPORTEUR_CHALLENGES_PRIMES_ENABLED` : après PR 1 à 4 en ligne, et après que
l'interrupteur soit posable (fiche A4 du plan d'annonce, défaut C11). Grâce à F1, l'allumer en
janvier ou en février ne fait perdre aucune prime de décembre, tant que c'est dans les 60 jours
après la date limite de paiement.

**Retour arrière** : éteindre l'interrupteur. Les primes et commissions déjà écrites restent ;
une commission gelée reste gelée (c'est voulu : de l'argent peut-être indu ne part pas).

---

## 7. Échéance du 1er janvier 2027

- Le constat de décembre commence au passage du **1er janvier**, **seulement** si
  l'interrupteur des primes est allumé. Aujourd'hui il n'est même pas posable (C11).
- Si les PR 1 à 4 ne sont pas en ligne au 1er janvier : **laisser l'interrupteur éteint**.
  Rien n'est perdu dès que la PR 1 est en ligne.
- Le seul vrai couperet est **lendemain de la date limite de paiement + 60 jours** (F1). Si la
  date limite de décembre est, par exemple, le 31 janvier, le couperet est le 1er avril.
- Si le challenge de décembre a été publié **sans** date limite de paiement, aucune prime ne
  se crée (comportement voulu, alerte « constat suspendu ») : voir Q1.

---

## 8. Questions au dirigeant

Sans réponse, le code suit la recommandation.

| #   | Question                                                                                                                                                                                           | Recommandation                                                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Le challenge de décembre a-t-il une **date limite de paiement** écrite dans son règlement ? Si non, aucune prime ne sera créée pour lui sans votre décision. Quelle date voulez-vous ?             | Mettre la date déjà annoncée aux apporteurs, s'il y en a une. Sinon le 31 janvier 2027.                                                                                 |
| Q2  | Si un paiement est saisi en retard, ou si on allume les primes en retard, pendant combien de temps peut-on encore créer une prime ?                                                                | **60 jours** après la date limite de paiement. Assez pour réparer un oubli, assez court pour clore le mois.                                                             |
| Q3  | Si vous archivez un challenge **en cours de mois** (par exemple une erreur), que garde l'apporteur ?                                                                                               | Les Journées facturées **jusqu'au jour de l'archivage** comptent encore. Archivé avant le premier jour : rien n'est dû.                                                 |
| Q4  | Un client se fait rembourser **une partie** d'une commande de Journées. Combien de Journées comptent encore ?                                                                                      | Au prorata de l'argent gardé, arrondi au plus proche, la moitié pile vers le bas. Exemple : 3 Journées, 1 remboursée → 2. Un geste commercial ne retire aucune Journée. |
| Q5  | Une prime déjà versée devient indue (le client a été remboursé). On la reprend **en entier** ?                                                                                                     | Oui, en entier : la prime est un tout. Vous gardez un bouton « Garder la prime » pour décider autrement, avec un motif écrit.                                           |
| Q6  | Quand une prime devient « à reprendre », on **bloque** son versement en attendant votre décision ?                                                                                                 | Oui. Rien n'est envoyé à l'apporteur à ce moment-là ; il est prévenu seulement quand vous décidez.                                                                      |
| Q7  | Une Journée vendue **sans cocher la case « Journée IA »** sur le devis, ou facturée **sans devis**, ne compte pas (ni pour la commission Journée IA, ni pour le challenge). On garde cette règle ? | Oui, avec une **alerte** à chaque cas pendant un challenge, pour corriger le devis. Compter autrement créerait deux vérités.                                            |
| Q8  | Les primes de décembre : on attend ces corrections avant d'allumer les primes ?                                                                                                                    | Oui. Rien n'est perdu (Q2), et sans elles une prime indue partirait sans retour possible.                                                                               |

---

## 9. Ce que ce plan ne fait pas

- Aucune migration, aucune suppression, aucune nouvelle valeur d'énumération, aucun nouveau
  gabarit d'e-mail.
- Pas de C5 (alerte de création et délai de versement), C7 (refus automatique sans retour),
  C9 à C17 : ils restent au § 9 du plan d'annonce.
- Pas de désarchivage de challenge.
- Pas de reprise partielle d'une prime.
- Pas de changement de la règle des commissions (case `journeeIa`, factures sans devis).
