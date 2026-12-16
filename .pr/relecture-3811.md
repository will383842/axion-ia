# Relecture de la PR #3811 : `feat/demandes-page-alertes-4h` (tête `ef9fa39c`)

Relecture unique, faite le 16/12/2026 par une routine automatique. Aucun code de la PR n'a été modifié.

## Verdict : **À CORRIGER**

Deux défauts bloquants (B1, B2), deux défauts à corriger dans la même PR (C1, C2) et des remarques mineures.
Les points 1 (aucune coordonnée dans Telegram), 3 (accord v3) et 6 (tests) sont **bons**.

Tests rejoués sur la branche : les 86 fichiers de tests touchés ou liés (`src/server/equipe/demandes`,
`src/lib/equipe/__tests__`, tous les `*.spec*` du diff, `telegram-sans-donnees-personnelles.spec.ts`) :
**1 014 réussis, 0 en échec**.

---

## B1 (bloquant, point 5) : l'alerte « 2 h après » n'est jamais envoyée après un long week-end férié

`src/server/equipe/demandes/alertes-reprise.ts:16` et `:38` ne lisent que les reprises des **3 derniers jours civils**
(`FENETRE_REPRISES_MS = 3 * 86_400_000`). La seconde alerte part 120 minutes **ouvrées** après la reprise
(`src/lib/equipe/etat-rappel.ts`, `limiteRappelAxion`). Quand un férié s'ajoute au week-end, cet instant tombe
**après** la fin de la fenêtre de 3 jours : la demande ne figure plus dans la lecture, et l'alerte `non_recontacte`
ne part jamais. La console garde la pastille, mais Telegram reste muet.

Mesuré avec le code de la PR (passages toutes les 5 minutes, simulés sur l'heure qui suit l'échéance) :

| Reprise (heure de Paris) | Seconde alerte due | Écart | Alertes `non_recontacte` |
| --- | --- | --- | --- |
| jeu. 24/12/2026 18 h 00 (Noël le vendredi) | lun. 28/12/2026 10 h 00 | 88 h | **0** |
| ven. 14/05/2027 18 h 30 (lundi de Pentecôte) | mar. 18/05/2027 10 h 30 | 88 h | **0** |
| ven. 18/12/2026 18 h 30 (week-end normal) | lun. 21/12/2026 10 h 30 | 64 h | envoyée |

Le premier cas tombe dans **8 jours**. Correction possible : borner la lecture en jours **ouvrés**, ou à
au moins 5 jours civils (la clé Redis dure 7 jours : aucun doublon possible à 5 jours). Ajouter un test qui fixe le
cas « veille de Noël ».

## B2 (bloquant, point 4) : « Camille est prévenue et dispose de 4 heures » est dit alors que ce n'est pas le cas

La promesse n'est soumise qu'à deux interrupteurs et à la pause (`src/server/equipe/demandes/promesse.ts:16` et `:19`).
Or la personne n'est prévenue, et la fenêtre de 4 heures n'est ouverte, que sous d'autres conditions encore :

1. **Accord de publication v2 ou v3** (`src/server/equipe/demandes/decision.ts:33`). Une page publiée sous l'accord
   v1 promet « Camille est prévenue » alors que la demande sort en `non_envoye_accord_manquant`.
2. **Pas d'opposition** de la personne aux e-mails (`decision.ts`, `non_envoye_opposition`).
3. **SIRET d'une entreprise libre** : la fenêtre de 4 heures n'existe que pour `avec_coordonnees`
   (`src/server/equipe/demandes/informer.ts:88` et `:110`). Avec le SIRET d'une entreprise **cliente ou déjà suivie**,
   la personne reçoit l'information sans coordonnées, aucune fenêtre n'est ouverte et Axion-IA.com reprend
   aussitôt (`decision.ts:38`). Pourtant la FAQ dit « … dispose de 4 heures ouvrées pour vous répondre **si vous
   indiquez votre numéro SIRET** » (`src/lib/equipe/promesse-reponse.ts:71`), ce qui présente le SIRET comme une
   condition suffisante. Même chose pour `promesse-reponse.ts:42`, `:59` et l'aide sous le champ, `:65`
   (« Avec votre SIRET, Camille peut vous répondre directement »).

Ces phrases contredisent la notice de confidentialité, qui reste prudente et exacte : « Le collaborateur **peut être**
informé […] Si votre demande porte le numéro SIRET d'une entreprise **qui n'est ni cliente d'Axion-IA.com, ni déjà
suivie** […] » (`src/content/legal.ts:711`). L'ancien code interdisait justement « est informé(e) » : le commentaire
supprimé de `src/lib/equipe/ecrire-a.ts` disait « jamais « est informé(e) » : le collaborateur n'est prévenu que sous
conditions décidées par le serveur ».

Correction possible :
- faire porter à `promesseQuatreHeures` **aussi** `aAccordPublicationPourInformer(membre)` et l'absence d'opposition
  (la même source que `enregistrerDemandePage`) ;
- écrire la condition entière, par exemple « si vous indiquez le numéro SIRET d'une entreprise qui ne travaille pas
  encore avec Axion-IA.com », ou revenir à « peut être prévenu(e) ».

## C1 (à corriger, point 4) : la fiche continue de promettre jusqu'à 24 heures après une pause

`src/app/[locale]/equipe/[slug]/page.tsx:150` : `revalidate = 86400`. La promesse y est calculée au rendu
(`page.tsx:100`, `:111`, `:453`). Ni `ecrireInformation` (pause de la personne, `src/server/actions/equipe/information.ts`)
ni le changement d'un interrupteur ne relancent la page (`revalidatePath` absent). Une personne mise en pause garde
donc sur sa fiche « est prévenue et dispose de 4 heures » jusqu'à 24 heures. La sous-page « Écrire à » est en
`force-dynamic`, donc exacte. Correction : `revalidatePath` de la fiche dans l'action de pause et dans celle des
interrupteurs, ou lecture de la promesse côté requête.

## C2 (à corriger) : texte de l'alerte faux pour le motif `email_non_remis`

`src/server/equipe/demandes/alertes-reprise.ts` alerte aussi les reprises `email_non_remis` (ligne `MOTIFS_ALERTES`).
Le texte est alors « ⏰ Les 4 heures ouvrées sont passées : Camille n'a pas rappelé … »
(`src/features/apporteurs-reseau/alerte-telegram.ts:285`). C'est faux dans ce cas : l'e-mail n'est jamais arrivé chez
la personne, et les 4 heures ne sont pas écoulées. Le message est interne, mais il oriente mal la reprise. Il faut
passer le motif et adapter la phrase (« l'e-mail à Camille n'a pas été remis »).

---

## Points vérifiés et bons

### (1) Aucune coordonnée dans Telegram : **BON**
`alerterDemandeNonRappelee` (`src/features/apporteurs-reseau/alerte-telegram.ts:276-293`) n'envoie que le prénom de la
personne de la page, le nom de l'entreprise et un lien vers la console. Le message du client, son nom, son e-mail, son
téléphone et le SIRET ne sont pas lus (`alertes-reprise.ts`, `select` : `companyName` et `firstName` seulement). Test :
`alertes-reprise.spec.ts`, qui vérifie l'absence de `@`, `+33`, `tel` et `siret`. `telegram-sans-donnees-personnelles.spec.ts`
passe.

### (2) Ni doublon ni rattrapage massif : **BON, avec réserves**
- Une seule alerte par demande et par étape : la clé `demande-page-<étape>-<id>` (Redis `SET NX`, 7 jours,
  `alerte-telegram.ts:288`) est libérée si l'envoi échoue. La fenêtre de lecture (3 jours) est plus courte que la clé
  (7 jours) : aucune nouvelle alerte n'est possible.
- Au déploiement, le rattrapage est **borné** : seules les reprises de moins de 3 jours, encore `en_cours`, sans
  rappel ni visio, sont lues (`alertes-reprise.ts:38-43`). Les plus anciennes ne déclenchent rien. Au premier passage,
  une demande reprise il y a plus de 2 heures ouvrées reçoit ses deux alertes ensemble. C'est acceptable, à
  condition de corriger B1 avec une borne raisonnable (5 jours), pas illimitée.
- Réserve : `isDuplicate` répond « pas de doublon » quand Redis lève une erreur (`src/server/notifications/dedup.ts:27`).
  Si Redis est instable alors que BullMQ fonctionne, une alerte peut repartir à chaque passage (toutes les 5 minutes,
  `PATTERN_DEMANDES_REPRISE`). Le défaut est antérieur à la PR et commun à tout `alerte-telegram.ts`, mais il touche
  ici une boucle qui tourne toutes les 5 minutes.
- Réserve : `take: 200` avec `orderBy: repriseAt asc` (`alertes-reprise.ts:64-65`). Une demande déjà alertée reste dans
  la lecture pendant 3 jours. Au-delà de 200 demandes en attente, les plus récentes ne seraient jamais lues. C'est
  improbable au volume actuel.

### (3) Rien n'est envoyé sans l'accord requis : **BON**
`enregistrer.ts` passe de `aAccordPageV2` à `aAccordPublicationPourInformer` (v2 ou v3). Le texte de l'accord v3
(PR #3536, `pc/ma-page-web-lot3`, `src/lib/equipe/donnees/consentements.ts`, `ACCORD_PAGE_V3_PARAGRAPHES`) reprend
**tous** les paragraphes de la v2, dont « Les demandes reçues » : « Axion-IA.com peut me transmettre sa demande et
ses coordonnées, pour information ». L'information est donc couverte. La v1, une chaîne vide ou une valeur absente
restent refusées (`accord-v2-ou-v3.spec.ts`). Remarque : la PR #3536 n'est **pas fusionnée**. Tant qu'elle ne l'est
pas, personne n'a d'accord v3 en base, et la branche v3 ne s'applique à personne. Il faut fusionner #3536 avant, ou
en même temps.
L'envoi au client (relances J+2 et J+7) n'est pas touché par la PR.

### (4) Avenant en vigueur : **BON** sur le fond, à l'exception de B2
L'avenant (`src/features/apporteurs-reseau/avenant-page/texte.ts:27`, `:36`) dit que la Société répond à l'entreprise,
que la personne n'est « jamais tenue » de la contacter et (art. 3, `:39`) qu'« aucun rappel ne vous est adressé ».
« Dispose de 4 heures » n'impose rien à la personne, et les alertes vont au salon interne « Clients », pas à la
personne : il n'y a pas de contradiction. Il reste une nuance de formulation : « Passé ce délai, Axion-IA.com prend le
relais et vous répond » laisse entendre qu'Axion-IA.com ne répond pas avant, alors que l'avenant et l'accord disent
« la Société lui répond » sans condition.

### (5) Heures ouvrées, week-ends, fériés : **BON** dans le calcul, **À CORRIGER** dans la lecture (B1)
Le calcul passe par `minutesOuvreesEntre` et `ajouterMinutesOuvrees` (`src/lib/heures-ouvrees.ts`) : 9 h à 19 h,
heure de Paris, du lundi au vendredi, fériés de métropole exclus. Ces fonctions sont antérieures et déjà testées.
Seule la fenêtre de 3 jours civils de B1 est fausse. Il reste un cas mineur : une reprise `email_non_remis` peut tomber
la nuit ou le week-end, et la première alerte part alors immédiatement, hors heures ouvrées.

### (6) Tests réels, pas affaiblis : **BON**
Les tests existants ont été réécrits selon les nouveaux textes, sans être assouplis. La garde « aucune promesse ferme »
est même plus stricte dans le cas par défaut (`not.toMatch(/heures|prévenu|inform/)`). Les nouveaux tests exercent le
vrai code : `passerAlertesDemandes` avec une base factice, et `promesseQuatreHeures` avec ses cinq cas. En revanche,
aucun test ne couvre B1 (long week-end), B2 (accord absent, entreprise déjà suivie) ni C2.

## Remarques mineures
- `src/app/[locale]/equipe/[slug]/page.tsx:98-99` : le nouveau JSDoc est inséré sous l'ancien. Le commentaire
  « Fiche d'un membre publié… » décrit désormais `promesseDuMembre` au lieu de `ficheDuMembre`.
- `lireReperesFiche(slug)` est appelé deux fois par rendu de la fiche, une fois dans `promesseDuMembre` et une fois
  dans `ficheDuMembre`. `lireReperesFiche` (`src/lib/equipe/collaborateurs.ts:120`) n'est pas mis en cache, d'où une
  requête Prisma de plus par rendu. C'est sans effet fonctionnel.
