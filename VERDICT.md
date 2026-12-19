# Verdict de relecture — PR #4178 (données et concurrence)

- Tête relue : `00ebfe14` (branche `claude/attribution-appel`).
- Périmètre : ce qui est propre à la PR, soit les commits `746d8e1e` et `00ebfe14` après la fusion `91b42df6`
  (ce qui vient de `claude/attribution-forcee-confirmations` et de `claude/appel-emetteurs` est écarté).

## Verdict : À CORRIGER

Deux règles du lot ne tiennent pas quand le SIRET saisi n'est pas celui de la demande (même SIREN), cas que le
code permet explicitement avec un simple avertissement. Reproduit sur Postgres réel.

## Constats

### Grave 1 — Réservation d'un autre forcée quand le SIRET saisi diffère de celui de la demande

- `src/features/apporteurs-reseau/attribution-appel.ts:247` (périmètre bâti sur le SIRET saisi) et
  `src/features/apporteurs-reseau/affectation-forcee.ts:476` (SIRET différent, même SIREN : permis).
- Scénario : demande `appel_v4` d'un apporteur A en état `contact` (contact noté), sur un établissement S1.
  L'administrateur attribue à B en saisissant un autre établissement S2 du même SIREN. `lireReservationsDAutres`
  ne regarde que S2 : la demande de référence n'y figure pas. Résultat mesuré : `ok: true`, la demande passe
  `forcee`. La règle « réservation d'un autre = refus jamais confirmable » est contournée.
- Correctif : contrôler la demande de RÉFÉRENCE elle-même, indépendamment du périmètre saisi (état `contact` ou
  `appelContactId` posé, apporteur ≠ attributaire ⇒ `deja_suivie`), ou bâtir le périmètre sur l'union du SIRET
  saisi et du SIRET de la demande. Ajouter le cas au test d'intégration.

### Grave 2 — Option d'un autre encore à l'heure forcée sans confirmation (même cause)

- Mêmes lignes ; `controlerAppel` calcule `enCours` sur `options`, filtrées par le SIRET saisi.
- Scénario : demande de A en `option` à l'heure sur S1 ; attribution à B sur S2 (même SIREN), sans
  `confirmeAutreOption`. Résultat mesuré : `ok: true`, la demande passe `forcee`, aucune confirmation demandée.
- Correctif : inclure la demande de référence dans le calcul de `enCours` (si `option`/`essai`, sans reprise,
  heure limite future, autre apporteur), quel que soit son SIRET.

### Moyen 3 — Demande `garde_v3` : l'option `appel_v4` d'un autre sur le même établissement reste ouverte

- `src/features/apporteurs-reseau/affectation-forcee.ts:382` (`controlerAppel` sauté dès qu'une demande non
  `appel_v4` est liée).
- Scénario mesuré : option `appel_v4` d'un apporteur A à l'heure sur S ; attribution à B depuis une demande
  `garde_v3` sur S : `ok: true`, présentation confirmée pour B, l'option de A reste `option` sans reprise.
  Deux priorités coexistent ; la demande de A est dans un état que le reste du circuit ne prévoit pas.
- Correctif : la demande `garde_v3` elle-même ne change pas, mais lancer `controlerAppel` avec `demande: null`
  (comme sans demande liée) pour les options `appel_v4` du périmètre, ou refuser tant qu'une telle option court.

### Moyen 4 — `attribuee` garde la reprise de l'échéance : les réponses du client ne parviennent plus

- `src/features/apporteurs-reseau/attribution-appel.ts:386-394`.
- Option échue non balayée, même apporteur : la demande finit `attribuee` avec `reprise_at` et `reprise_motif =
appel_echu` (voulu par le test). Or `emettreReponseClient` ignore toute ligne à `repriseAt` posé
  (`src/server/equipe/demandes/emetteurs-appel.ts:389`) : l'apporteur attributaire ne reçoit pas les réponses
  du client. Même effet pour une demande déjà balayée (`echue`) puis attribuée à son apporteur.
- Correctif : soit remettre `reprise_*` à vide en passant à `attribuee` (la fermeture reste tracée dans la
  trace `apporteur_affectation_forcee`), soit faire lire `attribuee` comme vivante par les émetteurs. Trancher
  et tester le cas.

### Mineur 5 — `maintenant` calculé hors de la fonction relancée

- `src/features/apporteurs-reseau/affectation-forcee.ts:247` (préexistant, mais la PR y adosse désormais le
  choix « à l'heure / échue »). Règle du dépôt : `new Date()` DANS la fonction relancée.
- Correctif : calculer `maintenant` au début du rappel passé à `avecRelanceSerialisation` (garder `e.maintenant`
  pour les tests).

### Mineur 6 — L'avertissement « autre option » écrase celui de l'autre établissement

- `src/features/apporteurs-reseau/affectation-forcee.ts:512` : un seul avertissement rendu. Les deux devraient
  être affichés.

### Mineur 7 — Alerte Telegram nommée

- `src/features/apporteurs-reseau/affectation-forcee.ts:630` : l'alerte porte la dénomination et le prénom.
  Canal interne, hors journal, donc compatible avec « traces par codes » ; à confirmer comme voulu.

## Points vérifiés et tenus

1. Verrous : SIREN triés puis demande (`verrouillerDemande`, `avecDemande: true`) en première requête ; lectures
   par `tx` ; 40P01 sous P2010 relancé (`serialisation.ts`, test dédié vert).
2. Confirmation d'une option d'un autre exigée côté serveur (`controlerAppel`), pas seulement à l'écran ;
   réservation d'un autre refusée même confirmée — vrai quand le SIRET saisi est celui de la demande (voir 1 et 2).
3. Option échue non balayée fermée (`echue`, `appel_echu`, `systeme`) avant l'attribution.
4. Même apporteur ⇒ `attribuee` + présentation liée ; autre ⇒ `forcee` avec reprise ; écriture conditionnelle
   perdue ⇒ transaction annulée.
5. Propre entreprise : confirmation toujours exigée, contrôle avant écriture ; aucune écriture de commission.
6. Un seul e-mail (`demande-appel-attribuee`), après la transaction, au lieu de l'annonce historique.
7. Action réservée à `super_admin` (`peutEngager`), motif minimal conservé, trace par codes.
8. `garde_v3` et demandes sans régime : chemin inchangé ; interrupteur `affectation_forcee` toujours requis.

## Contrôles réellement joués

- Postgres 16 local, `prisma migrate deploy` : toutes les migrations appliquées.
- `tests/integration/apporteurs/attribution-appel-postgres.spec.ts` : 23/23 verts.
- Essais jetables (non poussés) sur la même base : constats 1, 2 et 3 reproduits (`ok: true` là où un refus
  ou une confirmation était attendu).
- Vitest des deux tests unitaires touchés par la PR : 27/27 verts.
- ESLint et Prettier sur les fichiers de la PR : propres.
- Non joués : `tsc` complet, `tests/unit/ci`, build.
