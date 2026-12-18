# Relecture Opus — PR #4043 (`claude/fix-b2-alerte-sans-fenetre`, commit c99c48d6)

**Verdict : BON** (fusionnable ; points 1 à 3 à lire avant, aucun n'est bloquant).

Lecture seule. Diff : 2 fichiers, +23 / −2. Aucun interrupteur touché (`CLES_EQUIPE.fenetreRappel` lu comme avant, `alertes-reprise.ts:36`).

## Ce qui a été vérifié et tient

- Le motif `sans_fenetre` existe déjà dans le type `MotifReprise` (`src/lib/equipe/etat-rappel.ts:14`) et dans le commentaire du schéma (`prisma/schema.prisma:20521`, texte libre, pas d'énumération Postgres) : aucune migration, aucun contrat app↔worker nouveau.
- Seul écrivain : `reprendreSansFenetre` (`src/server/equipe/demandes/fenetre.ts:74-83`), qui pose `repriseAt = réception` et n'écrit que si l'interrupteur est allumé. Interrupteur éteint ⇒ aucune ligne `sans_fenetre` ⇒ le changement est inerte.
- Étape `reprise` sautée pour ce motif (`alertes-reprise.ts:112`) : court-circuit `&&`, donc `alerter` n'est même pas appelé et aucune clé Redis `demande-page-reprise-*` n'est posée.
- `non_recontacte` à 2 h ouvrées : `etatRappel` part de `repriseAt` (= réception) via `debutDuTour` (`etat-rappel.ts:78-80`) et compare à `ALERTE_NON_RECONTACTE_MINUTES_OUVREES` en minutes ouvrées (`minutesOuvreesEntre`, fuseau Paris et jours ouvrés déjà couverts par `src/lib/__tests__/heures-ouvrees.spec.ts`). Une demande reçue le soir ou le week-end alerte donc 2 h après l'ouverture suivante, comme pour les autres motifs.
- Idempotence inchangée : clé `demande-page-non_recontacte-<id>` (`src/features/apporteurs-reseau/alerte-telegram.ts:297`), 7 jours, > fenêtre de lecture de 5 jours. Pas de doublon.
- Aucun `switch` exhaustif sur `MOTIFS_ALERTES` ; le paramètre `motif` d'`alerterDemandeNonRappelee` (`alerte-telegram.ts:280`) n'est pas élargi et n'a pas à l'être, l'étape `reprise` n'étant jamais demandée pour ce motif.
- Console : `etatRappel` traitait déjà `sans_fenetre` (pastille « alerte ») ; Telegram et console disent maintenant la même chose.
- Tests : le test de la clause `where` est mis à jour (`__tests__/alertes-reprise.spec.ts:131`) ; deux cas neufs bornent 1 h 59 / 2 h 01 ouvrées (`:216-233`).

## Points

1. **Vague d'alertes au premier passage après mise en ligne** — `alertes-reprise.ts:19,41`. La lecture remonte 5 jours. Toutes les demandes `sans_fenetre` reçues depuis le 13/12 environ, toujours `en_cours` et sans rappel noté, déclencheront leur `non_recontacte` d'un coup (jusqu'au lot de 200) dans le salon Clients au premier passage du worker. C'est le comportement voulu, mais à prévenir : compter avant la fusion les lignes `repriseMotif = 'sans_fenetre' AND repriseAt >= now() - 5 jours AND rappelPersonneAt IS NULL AND rappelAxionAt IS NULL AND calendlyEventId IS NULL AND issue = 'en_cours'`, et noter à la main celles déjà rappelées hors console pour éviter de fausses alertes.
2. **Libellé Telegram un peu faux pour ce motif** — `src/features/apporteurs-reseau/alerte-telegram.ts:295`. Le texte dit « 2 heures ouvrées après la reprise par Axion-IA.com » ; pour `sans_fenetre`, aucune alerte de reprise n'est partie et le délai court depuis la réception. Suggestion (PR à part) : « 2 heures ouvrées après la réception » quand le motif est `sans_fenetre`. Ne bloque pas.
3. **Pas de signal Telegram avant 2 h pour ces demandes** — `alertes-reprise.ts:112`. Choix conforme à la règle « appel réel » (pas d'étape de reprise), mais l'équipe n'est prévenue qu'à l'alerte rouge ; la console est le seul signal pendant les 2 premières heures ouvrées. À confirmer par Will si c'est bien voulu.
4. **Commentaires périmés (nit)** — `alertes-reprise.ts:2` (en-tête : « reprise `echeance` ou `email_non_remis` » seulement) et `__tests__/alertes-reprise.spec.ts:128` (titre du test : « motifs autres que échéance / e-mail non remis »). À aligner au prochain passage.
5. **Fixture de test peu réaliste (nit)** — `__tests__/alertes-reprise.spec.ts:219`. La ligne `sans_fenetre` garde `fenetreRappelFinAt: REPRISE` hérité de `ligne()`, alors qu'en vrai elle vaut `null`. Sans effet sur le résultat (`repriseAt` non nul ferme la fenêtre, `etat-rappel.ts:100-104`), mais `fenetreRappelFinAt: null` rendrait le cas fidèle et couvrirait la branche `debutDuTour` réelle.
