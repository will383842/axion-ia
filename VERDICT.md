À CORRIGER

# Verdict Sonnet · PR #4100 « Gestes de la carte appel, non branchés »

**Tête relue : `c6745d8021`** (son seul commit, base #4094). Un point demandé ne tient pas : les dates impossibles ne sont pas refusées (constat 1). Le reste est bon.

## Contrôles lancés

`vitest` sur le dossier `demandes/appel` : 7 fichiers, 190 tests verts. La suite `emprunt/verification.spec.ts` ne se charge pas dans mon environnement (client Prisma non généré), à l'identique sur le commit parent : elle n'est donc pas lue ici, à vérifier par la CI. Les 5 autres fichiers d'emprunt sont verts.

## Constat bloquant

### 1. [À CORRIGER] Une date impossible est acceptée et décalée au lieu d'être refusée

Fichier : `src/app/apporteur/dossier/[id]/[jeton]/demandes/appel/appel-actions.ts`, `lireFaitAt` (champ `quandAt`) et la lecture de `datePrevue` dans `noterContactAppel`.
Cause : `fromParisLocalInput` (`src/lib/calendar-grid.ts:115`) ne contrôle que la forme ; `Date.parse` de V8 reporte les jours qui n'existent pas.
Scénario, mesuré sur la tête avec le moteur simulé :
- essai avec `quand=autre`, `quandAt=2026-02-30T10:00` → redirection `fait=essai`, `faitAt` transmis au moteur = `2026-03-02T09:00Z` ;
- contact avec `datePrevue=2026-04-31` → `fait=contact`, `suiteAt` transmis = `2026-05-01` ;
- de même `T24:00` passe (lendemain 0 h).
Un envoi forgé (un champ `datetime-local` ne produit pas ces dates) fait donc écrire une date que la personne n'a pas saisie, sans refus. Aucun test ne couvre ce cas.
Correctif : après lecture, comparer la date reconstruite à la saisie (formater l'instant en heure de Paris et exiger `AAAA-MM-JJTHH:MM` identique), ou valider jour/mois/heure avant l'appel ; refuser avec le code `saisie`. Ajouter les trois cas (30/02, 31/04, 24:00) aux tests.

## Réserves

2. **[RÉSERVE] `datePrevue` n'a aucune borne.** Une date passée (1999) ou antérieure à `faitAt` est transmise au moteur. Le commentaire dit que seul le moteur contrôle `faitAt` contre la prise ; rien ne dit qui contrôle `suiteAt ≥ faitAt`. À écrire dans le contrat du moteur, ou à refuser ici.
3. **[NOTE]** `souhait.split(":", 2)` tronque : `rien:budget:xxx` est lu comme `rien:budget`. Sans conséquence (valeur de liste), mais le refus strict serait plus net.
4. **[NOTE]** Une panne avant la garde (lecture du dossier, base) ne redirige pas : la page se recharge sans bandeau. Choix documenté ; à garder en tête au branchement.

## Points demandés

| Point | Résultat |
| --- | --- |
| Identité et jeton contrôlés à chaque action | OUI : `executer` relit le dossier par son lien, l'état « signé », `restreint`, l'appartenance de la demande ; l'`apporteurId` vient du dossier, jamais du formulaire |
| Refus sans écriture par le moteur par défaut | OUI : `gestesAppel()` rend `indisponible` pour les quatre gestes, test dédié |
| `redirect` hors du `try` | OUI (test dédié) |
| Dates impossibles refusées | **NON** (constat 1) |
| Dates avant la prise refusées | Déléguées au moteur (non écrit) ; le contrat le dit |
| Longueur bornée | OUI : note 500, personne 120, caractères de contrôle refusés, identifiants coupés à 100, clé d'envoi en UUID |
| Aucun détail technique affiché | OUI : toute exception devient le code `indisponible`, l'adresse ne porte qu'un code de liste ; le journal ne reçoit rien de personnel |
| `emprunt/verification.ts` sans effet ailleurs | OUI : un seul membre ajouté à une union de types ; seuls `garde-acte.ts` et `actions-v2.ts` l'importent comme type |
| Non branché | OUI : un test lit les importations |

## Mutations (une à la fois, remises ensuite ; arbre propre) : 10 sur 10 détectées

Retrait du contrôle d'appartenance de la demande ; retrait de l'état « signé » ; note à 5 000 ; retrait de la certification ; date future permise ; retrait du refus en emprunt ; moteur par défaut qui répond autre chose ; identité prise du formulaire ; `redirect` dans un `try` ; motif de « rien » non exigé.

## Recommandation

Corriger le constat 1 (petit : une comparaison et trois tests), puis fusionnable ; traiter la réserve 2 avant le moteur réel.
