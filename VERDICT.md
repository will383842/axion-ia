4a980f5623f2a7a159bfc045361cc804888f57ad BON AVEC RÉSERVES

# PR 4133 — garde au clic « Je prends cette demande » (relecture argent et données)

- Base `claude/coherence-demandes` (7780868e) : seul le delta propre est relu (2 commits, 3 fichiers). PR 4088 et `main` exclus. PR non modifiée.
- Tests : `garde-clic.spec.ts` et voisins 332/332 verts ; intégration `garde-clic-controles.spec.ts` 2/2 verte sur Postgres 16 jetable.
- Mutations (3/3 tuées) : contrôle même SIREN retiré (2 unitaires + 1 intégration rouges) ; `memePerimetre` forcé à vrai (1 rouge) ; réservation ignorée dans `presentationOccupe` (1 rouge).

## Points vérifiés

- Deux valeurs vides jamais égales : `sirenNormalise` + `memeValeur` (`recoupement-apporteur.ts:37-44`) ; test « SIREN vides des deux côtés ». OK.
- Même SIREN que l'apporteur : `garde-clic.ts:223` rend `false`, donc `non_reservable`, message neutre `MESSAGE_NON_RESERVABLE` qui ne dit pas pourquoi ; transaction annulée, rien d'écrit (prouvé en intégration). OK.
- Adresse IP : aucune lecture d'IP dans ce chemin ; le signal technique reste « à examiner », jamais un refus (`recoupement-apporteur.ts:60`). OK.
- Panne du calcul : `estEntrepriseDeLApporteur` attrape, laisse passer et prévient l'équipe (Sentry, `presentations.ts:326-331`). OK.
- Lectures et verrous : fiche de l'apporteur, présentations, établissements et réservations lus après le verrou par SIREN, dans la transaction sérialisable (`lireEtablissements(ids, tx)`, `lireReservations(ids, tx)`). Pas de course. OK.
- Demande ordinaire (SIREN différent, aucune présentation existante) : chemin inchangé ; la signature est lue une fois au lieu de deux. OK.
- Textes simples, aucun nouveau texte visible. Tests utiles (périmètre, échéance, second clic, SIRET avec espaces).

## Réserves

### R1 — lier une présentation existante la rend « née d'une acceptation »

- `garde-clic.ts:244-250` lie la demande à une présentation vivante déjà déclarée. Or `presentationNeeDUneAcceptation` (`offre-acceptee.ts:21-34`) ne regarde que le lien : cette déclaration antérieure devient non démentable au titre de l'art. 3.7, rétroactivement.
- Scénario : déclaration faite avant l'offre, démentie ensuite par l'entreprise ; le geste de démenti est désormais refusé (`presentations.ts:864`, `manquement.ts:331`).
- Correctif : faire confirmer la règle par Will ; si elle n'est pas voulue, ne compter comme « née d'une acceptation » qu'une présentation dont `recueAt` vaut la réception de la demande, ou poser un marqueur au moment de la création ici.

### R2 — mineure : panne de lecture de la fiche = refus générique

- `garde-clic.ts:217` : une erreur base lors de la relecture de la fiche annule l'acceptation (`MESSAGE_REFUS`). Cohérent (rien d'écrit), mais distinct de la panne du calcul qui laisse passer. À documenter dans l'en-tête.
