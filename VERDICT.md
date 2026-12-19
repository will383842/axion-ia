À CORRIGER

# Verdict Sonnet · PR #3987 « Contrat apporteurs : conservation 3 ans et retrait de l'e-mail "Rien reçu ?" »

**Tête relue : `cf5a48927f`** (relecteur Sonnet, angle exactitude et régressions). Aucun conflit avec `origin/main` (`git merge-tree` propre).

## Contrôles lancés sur la tête

| Contrôle                                            | Résultat                   |
| --------------------------------------------------- | -------------------------- |
| `tsc --noEmit` (13 Go)                              | OK (code 0)                |
| ESLint (6 fichiers de code) + Prettier (3 fichiers) | OK                         |
| `vitest related`                                    | 5 fichiers, 36 tests verts |

## Constats

### 1. [BLOQUANT] Renvoi croisé erroné dans le nouvel article 12.1 bis

Le texte (`texte-avenant-2-11.ts`, Article 7) dit : « Lorsque la Société résilie le Contrat au titre de **l'article 11.1 ou de l'article 16** ». Dans le contrat (`contrat-v2.ts:699`), l'article 16 est **« Cession »** : il ne donne aucun droit de résiliation à la Société (c'est l'Apporteur qui peut résilier dans les trente jours de la cession). Les autres articles où la Société peut mettre fin au contrat sont 11.2 (exclu par la phrase suivante), 13.3 (refus d'avenant) et 15 (force majeure, « chaque partie peut résilier »). Un engagement unilatéral notifié à tous les apporteurs avec un mauvais renvoi est ambigu au pire endroit (le périmètre de la protection). À faire confirmer par l'avocat, puis corriger le renvoi avant toute notification.

### 2. [BLOQUANT] Le contrat promet une mise à l'écart que rien ne réalise, et qui contredit la fiche interne

Le nouvel article 7.2 promet « trois ans à compter de la réception ou du dernier contact, puis mise à l'écart ». Or `docs/rgpd/apporteurs-durees-conservation.md` (ligne 8) dit : « On ne met **jamais une personne** à l'écart : la fiche, les présentations, les commissions restent », et la décision de Will du 03/12/2026 écarte toute mise à l'écart automatique. La fiche mise à jour par la PR (`demandes-garde.md`) répète « aucune purge automatique ». Aucun traitement, planificateur ni procédure manuelle n'applique les trois ans. Écrire un délai chiffré dans un contrat sans mécanisme ni registre cohérent crée un engagement non tenu (RGPD art. 5.1.e). Il faut soit la procédure (même manuelle, avec échéance de revue datée), soit mettre le registre `apporteurs-durees-conservation.md` en cohérence dans cette PR (« conservation 3 ans puis revue manuelle »). La description annonce « mise à l'écart (aucune purge automatique) » : exact, mais le registre cité n'est pas touché.

### 3. [RÉSERVE] L'article 4.5 ter n'est appliqué par aucun code

« Aucune commission n'est due sur une commande passée par l'Apporteur ou sa propre entreprise (même SIREN) » : `commissions.ts` ne lit le SIREN que pour l'identité de facturation (lignes 1053, 1102, 1239…), pas pour annuler la commission. `animee-par-l-apporteur.ts` (même SIREN) concerne les formations animées, non branché, autre cas. Par ailleurs, la PR sœur #4088 ne livre à sa tête qu'un **signal** sur le même SIREN (le refus a été revert). Tant qu'aucun code n'exclut la commission, la clause est une promesse contractuelle qu'un humain doit tenir à la main : à écrire dans la description ou à tracer en PR suivante. Autre point : la clause n'existe qu'en 2.11 ; les apporteurs en 2.8/2.9 n'en bénéficient pas (voulu, test d'absence en 2.9).

### 4. [RÉSERVE, test muet prouvé par mutation] L'article 12.1 bis de l'avenant n'est testé par rien

Mutation : suppression complète de « Article 7 — Article 12.1 bis du Contrat » dans `texte-avenant-2-11.ts`, puis 8 fichiers de test avenant/contrat : **95 / 95 verts**. La ligne du résumé (article 2) est testée seulement indirectement. Un test de présence (comme celui du 4.5 ter pour le contrat) manque. (Mutation remise : worktree propre.)

### 5. [OK, vérifié]

- Description : numérotation de l'avenant cohérente (articles 1 à 7, aucun renvoi résiduel à un « article 8 » ni à la priorité retirée) ; 2.8 et 2.9 inchangés (tests de présence/absence) ; empreinte 2.11 mise à jour en un seul endroit, `remplacer()` échoue si l'ancre est introuvable ou ambiguë.
- `docs/rgpd/demandes-garde.md` : le retrait de « Rien reçu ? » est exact ; les colonnes restent en base et l'export les rend encore, comme écrit.
- Textes visibles : les deux lignes du résumé (conservation, 12.1 bis) sont claires et sans jargon.
- Aucun montant réel, aucun secret.

## Recommandation

Corriger le renvoi « article 16 » (constat 1), aligner le registre de conservation et/ou prévoir la procédure (constat 2), préciser dans la PR que 4.5 ter n'est pas encore appliqué par le code (constat 3), ajouter le test de présence de 12.1 bis (constat 4).
