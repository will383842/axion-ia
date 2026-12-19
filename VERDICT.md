BON AVEC RÉSERVES

Tête relue : `675fc5bd66` (branche `claude/commissions-memes-controles`, PR #4092). Contre-relecture du verdict `verdict/4092-opus` (tête `d4728f2145`, « À CORRIGER »).

# Contre-relecture ARGENT et DONNÉES — PR #4092

- **PR non modifiée**, ni passée prête, ni fusionnée. Données d'essai fictives.
- **Méthode** : lecture du dernier commit (`675fc5bd66`) et du code voisin ; tests unitaires ;
  20 mutations ; essais sur un **Postgres 16 local jetable** (toutes les migrations appliquées,
  vrai client Prisma, vraies transactions concurrentes) avec le banc d'essai du verdict précédent,
  plus 7 essais nouveaux.
- **Résultats bruts** : `vitest src/features/apporteurs-reseau src/components/admin/apporteurs` →
  576 fichiers, **7 164 tests verts** ; ESLint et Prettier propres sur les fichiers de la PR ;
  « Gate A · per-commit » verte sur la tête (les deux verdicts exigés sont rouges par construction :
  PR en brouillon).

## Les six points demandés

| # | Point | Où | Constat |
|---|---|---|---|
| 1 | Décision de la console toujours prioritaire, confirmée ou non ; ligne ouverte non décidée = pas de commission | `passage-quotidien.ts:1647` ; relecture sous verrou `:1930` (ligne relue d'abord) | **Corrigé.** Essais réels 6 et 7 du verdict précédent : plus aucune commission après « aucune » puis confirmation, ni sur ligne non décidée. |
| 2 | Date du devis qui écarte une présentation alors qu'une autre couvre : résultat de la signature + contrôles rejoués ; doute = tous les candidats | `:1674-1700`, `tousLesCandidats` `:1591` | **Corrigé.** Essai réel 13 : la commission va à la présentation qui couvre selon la signature, rien n'est ouvert à tort. Cas « Société première » : la ligne porte tous les candidats (essai réel N6). |
| 3 | Verrou d'abord, lectures fraîches ensuite ; clé unique et P2002 gardés | transaction Read Committed `:1910-1930` | **Corrigé.** Essai réel 4 (transaction concurrente qui tient le verrou et écrit pendant l'attente) : l'écriture concurrente est désormais vue, rien n'est créé, la commande passe à attribuer. Trois passages simultanés : une seule commission (essai 2) ; deux commandes du même SIREN : pas d'interblocage (essai 3). |
| 4 | Client sans SIREN, commande soldée avant le 2026-12-19 (Paris) : jamais de commission automatique, à attribuer, pas de délai déjà passé dans l'alerte | `SIREN_PAR_SIRET_COMMISSIONNE_DEPUIS`, `:1583` ; message `siren-par-siret` | **Corrigé.** Borne vérifiée à la milliseconde sur base réelle (N1 : veille 23 h 59 59,999 Paris → à attribuer, une alerte sans délai ; N2 : 0 h → commission). Facture sans date de paiement = antérieure. Trois passages simultanés : 0 commission, une ligne (N4). Une décision « choisie » en console donne ensuite une commission, une seule fois (N7). |
| 5 | Alerte déjà envoyée testée avant lecture ; lien borné par la date de commande ; SIRET de la fiche en repli avec Luhn ; chaîne trouée ou > 10 maillons = à attribuer ; deux vides jamais égaux | `:1218`, `:1232`, `:1555`, `:2391` ; `etablissement-presentation.ts:66` | **Corrigé**, avec la réserve R1 sur le repli. Une empreinte vide n'est jamais calculée (`hashEmailForLookup` rend `null`), un SIRET vide ne donne aucun SIREN. Chaîne : 10 maillons lisibles, 11 = à attribuer, trou = à attribuer. |
| 6 | Une commission déjà née n'est jamais touchée | `:1655` | **Tenu.** Essai réel 12 et tests unitaires dédiés. |

Les quatre essais réels du verdict précédent qui **constataient** un défaut (4, 6, 7, 10) échouent
désormais sur leur ancienne attente, c'est-à-dire qu'ils rendent le bon résultat ; les 14 autres
restent verts.

## Mutations (20, code remis à l'identique, `git status` propre)

Sur `passage-quotidien.ts`, contre les trois specs de la PR (123 tests).

| Mutation | Échecs | Bilan |
|---|---|---|
| M1 décision lue seulement si la présentation n'est pas confirmée | 2 | tuée |
| M2 ligne non décidée laisse passer la décision | 0 | **survit — équivalente** : une ligne non décidée n'a pas de présentation choisie, `continue` suit de toute façon |
| M3 pas de bascule sur l'autre présentation couvrante | 3 | tuée |
| M4 candidats réduits aux seuls explicites | 2 | tuée |
| M5 retour en Serializable | 1 | tuée |
| M6 ligne à attribuer non relue sous verrou | 1 | tuée |
| M7 confirmation relue sous verrou ignorée | 1 | tuée |
| M8 règle de la date fixe jamais appliquée | 4 | tuée |
| M9 date fixe lue en UTC au lieu de Paris | 3 | tuée |
| M10 facture sans date de paiement traitée comme récente | 1 | tuée |
| M11 alerte déjà envoyée non testée | 1 | tuée |
| M12 lien sans borne de date | 1 | tuée |
| M13 clé de Luhn retirée | 2 | tuée |
| M14 chaîne illisible ignorée | 2 | tuée |
| M15 trou de chaîne lu comme complet | 1 | tuée |
| M16 plus de 10 maillons lus comme complets | 1 | tuée |
| M17 garde « commission déjà née » retirée | 2 | tuée |
| M18 délai réintroduit dans l'alerte de la date fixe | 1 | tuée |
| M19 « Société première » : candidat unique | 1 | tuée |
| M20 contrôles de l'autre présentation non rejoués | 1 | tuée |

**19 tuées sur 20**, la survivante est équivalente. Les mutations M6 et M7 du verdict précédent
(isolation, verrou), qui ne faisaient rougir aucun test, sont désormais couvertes (M5).

## Nouveaux défauts introduits par le dernier commit

Aucun défaut d'argent trouvé. Lu en particulier : l'ordre « décision → commission déjà née → date
fixe → contrôles » ; le `continue` sur ligne née sous verrou (le parrain n'est pas créé sans
filleul) ; la bascule sur une autre présentation (relue, contrôles rejoués, commission existante
respectée) ; la lecture groupée des empreintes. Réserves mineures ci-dessous.

## Réserves (mineures, non bloquantes)

- **R1 — repli sur le SIRET de la fiche** : `etablissement-presentation.ts:66` + `passage-quotidien.ts:1555`.
  Un SIRET de 14 chiffres présent sur le devis mais invalide (clé de Luhn) masque un SIRET valide
  sur la fiche client : aucun SIREN, et l'alerte ne part que si un lien par la personne existe.
  Choix assumé et testé par la PR (« le SIRET du devis fait foi »), mais contraire au principe
  « jamais de perte silencieuse ». Correction attendue : repli sur la fiche si le SIRET du devis
  échoue à la clé, ou alerte dédiée « SIRET du devis invalide ».
- **R2 — libellé des relances** : `passage-quotidien.ts:1133-1135`. Pour une ligne ouverte par la
  règle de la date fixe, les relances J+10 / J+15 parlent encore de « 15 jours de l'encaissement »
  alors qu'elles comptent depuis l'ouverture de la ligne. Correction attendue : libellé sans
  référence à l'encaissement pour ce motif (le message d'ouverture, lui, est juste).
- **R3 — candidats en cas de doute** : `passage-quotidien.ts:1591`. `tousLesCandidats` ne filtre ni
  l'établissement ni l'exclusion d'établissement : la console peut proposer une présentation d'un
  autre établissement. Sans effet d'argent automatique (la console décide), mais à signaler dans
  l'écran ou à filtrer.
- **R4 — acompte payé avant, solde après la date fixe** : `passage-quotidien.ts:1583` (`some`).
  La commande passe à attribuer (essai N3) alors que la commande est « soldée » après la date.
  Sens prudent (aucune commission indue) ; à confirmer ou à lire sur la dernière date de paiement.
- **Remarque, pas un défaut** : trois passages strictement simultanés peuvent enfiler deux fois
  la même alerte d'ouverture ; l'identifiant de tâche commun la dédoublonne dans la file.

## Conclusion

Les six défauts du verdict précédent sont corrigés, vérifiés par le code, par les tests, par
mutation et sur une vraie base. Bon pour la suite du circuit (passage en « prête », CI complète),
sous réserve des quatre points mineurs ci-dessus, à traiter dans cette PR ou dans une suivante.
