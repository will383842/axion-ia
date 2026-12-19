# Verdict — attribution du régime d'appel, intervalle depuis la réception

- PR : #4193 (brouillon), `claude/appel-attribution-intervalle` → `claude/appel-assemblage`
- Tête relue : `98b887c3`
- Verdict : **BON AVEC RÉSERVES** (réserves = choix à confirmer, listés plus bas ; aucun rouge connu)

## Ce qui est fait

1. **Rendez-vous pris entre la réception et le contact déclaré.** Nouveau module `src/features/apporteurs-reseau/reception-appel.ts` (sans `server-only`, lu aussi par le worker). Une présentation n'a une « date de réception » que si : demande `appel_v4` liée à cette présentation et au même apporteur, ligne de contact (`appelContactId`) de nature `contact` et non `non_retenue`, présentation reçue à la date de déclaration de cette ligne, aucune affectation forcée, une seule demande sur la présentation. Sinon rien. `rendezVousRecevable` reçoit `receptionDemandeAppel` : seule la borne basse de la prise change (la réception, si elle est lisible et antérieure à la saisie). Branché dans `validation-rendez-vous.ts` (lecture avec `tx`) et dans `rapprochement-rendez-vous.ts` (filtre des candidates + jugement). Toute autre présentation : appel identique (paramètre absent).
2. **Devis, commande signée, facture postérieurs à la réception.** `lireSignalements` prend un 6ᵉ paramètre `receptionAppel`. Ce qui suit la réception est rendu à part avec `demandeRecueLe` ; `signalementDejaConnue` ne le compte pas comme « déjà connue » ; la console affiche « … postérieur à la demande, à juger. Demande reçue le 10 décembre 2026 à 10 h ». Antérieur : inchangé. Branché dans `contact-auto.ts` (passage automatique) et dans la page console des entreprises.
3. **Attribution forcée pendant l'option d'un autre.** Refus `option_autre_en_cours`, message « Un autre apporteur suit cette demande jusqu'au samedi 19 décembre à 18 h. » (heure limite la plus tardive des options en cours, sans nommer personne ; année ajoutée si elle diffère). Retirés : `CODE_CONFIRMATION_AUTRE_OPTION`, `confirmeAutreOption` (cœur, action, écran), `messageAutreOption`, `bilanAutreOption`, `jusquAEnClair`, `avertissement`/`bilan`/`autreOption` du contrôle et de la trace, le bouton « Oui, attribuer quand même ». Après l'heure limite, l'attribution repasse (option close comme le fait l'échéance), motif de 15 caractères toujours exigé.
4. **Activité de l'entreprise de l'apporteur avant de proposer.** Un état ENREGISTRÉ existe : table `apporteur_controles_registre` écrite par le contrôle périodique `controle-registre.ts`. `poserAppel` (`garde.ts`) le lit dans sa transaction, après les verrous, sans appel réseau : `fermee` = aucune offre, demande rendue à l'équipe (motif existant `appel_sans_offre`, personne n'est nommé) ; `active` = offre ; aucune ligne ou `introuvable` = offre posée puis alerte Telegram (salon apporteurs, lien console seulement, une par apporteur pendant la déduplication) APRÈS la transaction.

Aucun interrupteur allumé, aucune migration, aucune nouvelle valeur d'énumération, aucune écriture `appel_v4` interrupteur éteint. Aucun fichier de la liste réservée touché (`examen-appel.ts`, `gestes-equipe.ts`, `controles-contact.ts`, `appel-gestes.ts`, `src/app/apporteur/**`).

## Réserves et doutes (à trancher)

- `src/features/apporteurs-reseau/reception-appel.ts:58` — la « réception » est `team_member_demandes.cree_at` (horloge de la base à l'écriture), pas `submissions.created_at`. Écart de quelques millisecondes possible avec l'heure de l'application.
- `src/features/apporteurs-reseau/regle-attribution.ts` (`reservationOccupe`, non modifié) — un rendez-vous EN ATTENTE pris entre la réception et la déclaration ne prolonge pas l'occupation au-delà du terme de la réservation (la garde d'occupation compare toujours à la saisie). Sans effet sur la validation elle-même ; à aligner si voulu.
- `src/features/apporteurs-reseau/signalements-presentation.ts` — les FACTURES postérieures à la réception sont traitées comme les devis (à part, non « déjà connue »). La consigne ne nommait que devis et commandes signées ; choix fait par cohérence. Si une fenêtre de page (E9b) existe aussi, c'est elle qui s'applique (inchangé).
- `src/server/equipe/demandes/garde.ts` (`etatRegistreApporteur`) — `fermee` bloque dès le premier contrôle enregistré (le contrôle périodique n'alerte qu'au 2ᵉ consécutif) ; `introuvable` est traité comme inconnu. L'état peut dater de 7 jours (davantage pour un résilié). Une erreur de lecture de la table dans la transaction fait échouer la pose (`non_ecrit`, échec fermé, l'orpheline est reprise par l'échéance), elle ne « propose et alerte » pas.
- `src/features/apporteurs-reseau/attribution-appel.ts` (`ecrireAppel`) — la branche « option d'un autre encore à l'heure » est devenue inatteignable ; elle lève `EcritureAppelPerdue` (tout est annulé) au lieu d'écrire `forcee`.
- Fenêtre app/worker : `contact-auto.ts` tourne dans le worker. Tant que le worker exécute l'ancien code, une présentation née d'un appel peut encore passer « déjà connue » d'office sur un devis postérieur. Aucun contrat de données changé (pas de colonne, pas d'énumération, pas de forme de tâche).

## Tests lancés (résultats réels)

- Postgres (`vitest.integration.config.ts`, base jetable locale) :
  - `tests/integration/apporteurs/reception-appel-postgres.spec.ts` (nouveau) : 7/7 — les quatre cas rendez-vous + devis postérieur / antérieur / sans demande d'appel.
  - `tests/integration/apporteurs/attribution-appel-postgres.spec.ts` : 30/30.
  - `tests/integration/apporteurs/appel-reception-postgres.spec.ts` : 28/28 (5 cas registre ajoutés).
- Unitaires : `reception-appel.spec.ts` (nouveau) 14/14, `rapprochement-rendez-vous.spec.ts` 57/57, `contact-auto.spec.ts` 22/22, `regle-attribution.spec.ts` 87/87, `garde.spec.ts` 54/54, `affectation-forcee.spec.ts` 64/64, `actions-affectation-forcee.spec.ts` 25/25, `attribution-appel-textes.spec.ts` 4/4, `affecter-de-force-autre-option.spec.tsx` 5/5, console entreprises (2 fichiers) 8/8.
- `tests/unit/ci` en entier + `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 251 fichiers verts, 1 sauté ; 2 293 tests verts, 11 sautés.
- `vitest related --run` sur les fichiers source touchés : arrêté par la limite de 25 min après 1 088 fichiers verts ; les 2 rouges vus (console entreprises, doublure manquante) corrigés et repassés au vert. Non rejoué en entier.
- `tsc --noEmit` (crochet de commit) vert ; prettier et eslint des 27 fichiers touchés verts.
- Gardes retirées une à une, test rouge constaté, garde remise : borne de la réception (2 rouges), ligne `non_retenue` (1), devis signé postérieur dans « déjà connue » (2), filtre des candidates du rapprochement (1), refus pendant l'option d'un autre (5 rouges en Postgres ; aucun en unitaire seul), état `fermee` (1), alerte « inconnu » (2 en Postgres), coupure des devis signés (1 en Postgres).
