f65821edeace9ac0d05c2b3cab87b298af2a36ac (#4119, tête relue) : BON AVEC RÉSERVES

## Portée
Delta propre = le commit `f65821edea` (6 fichiers, dont un test de 191 lignes). Exclus : #4093 (base `lecteurs-regime-appel`), #4030, et le calendrier lui-même (#4098, déjà sur main, repris par la fusion `98e0f27531`). Tests ciblés : `calendrier-demandes-lecteurs`, `etat-rappel*`, `fenetre-rappel`, `affectation-demande-regles`, `file-rappel` : 127 verts. J'ai aussi rejoué moi-même la fenêtre de 4 heures ouvrées sur des cas précis (Europe/Paris), avant et après la PR.

## Ce que fait la PR
`finFenetreRappel`, `limiteRappelAxion`, `finPriorite`, `minutesOuvreesEntre` (écran d'état) et la durée de la file passent au calendrier des demandes : lundi de Pentecôte travaillé, 24/12 et 31/12 fermés dès 12 h.

## Cas vérifiés (fenêtre = 240 minutes, ouvrées de 9 h à 19 h, Paris)
- avant 9 h (7 h 30) mardi : fin à 13 h le jour même (inchangé). 9 h pile : 13 h. 16 h pile : mercredi 10 h (3 h restent le soir, 1 h le lendemain). 16 h 01 : mercredi 10 h 01.
- vendredi 18 h 30 : lundi 12 h 30 ; vendredi 19 h pile (fermé) : lundi 13 h ; samedi : lundi 13 h. Inchangés.
- Pentecôte 2027 (lundi 17/05), 10 h : fin 14 h le jour même (avant la PR : mardi 13 h). Correct.
- 24/12/2026 : 10 h => lundi 28/12 11 h ; 11 h 30 => 12 h 30 ; 13 h => 13 h (avant la PR : jusqu'à 17 h le 24). 31/12 11 h => lundi 04/01 12 h (01/01 férié, week-end). Correct.
- Férié ordinaire (vendredi 08/05) : lundi 13 h. Changement d'heure (26/03/2027 et 29/10/2027 le soir) : une journée vaut toujours 600 minutes, résultats inchangés et justes ; la mesure 24/12 10 h => 28/12 9 h = 180 min (au lieu de 600).
- Précision : la limite « 16 h pile / avant 9 h / 18 h / 11 h » n'appartient PAS à cette fenêtre ; c'est `heureLimiteGarde` (régime garde), non touchée ici.

## Constats
1. **Conflit certain avec #4030** : `git merge-tree` rend un conflit dans `affectation-demande-regles.ts`, son test, et `fenetre-rappel.ts` (commentaire de tête). Contre main actuelle : aucun conflit. Résolution à noter pour la seconde des deux PR à fusionner : dans `affectation-demande-regles.ts`, `finPriorite` doit rester celle de #4030 (`heureLimiteGarde`, plus de `PRIORITE_MINUTES_OUVREES`) et la ligne ajoutée par #4119 (`calendrierDemandes`) disparaît ; `fenetre-rappel.ts` garde le calendrier de #4119 avec le commentaire « fenêtre INTERNE » de #4030. Le test de #4119 qui compare « fenêtre et fin de priorité : même instant » (`calendrier-demandes-lecteurs.spec.ts:20`) devient faux après #4030 (la priorité n'est plus 240 minutes) : à réécrire.
2. **Pastille #12 oubliée** — `src/server/equipe/demandes/console.ts:85-96` (`jourOuvreDe`) utilise encore `estJourCivilOuvre` : Pentecôte y est chômée et le 24/12 y est ouvré toute la journée. Scénario : demande reçue lundi de Pentecôte à 10 h ; la fenêtre dit « 14 h », la pastille attend mardi 18 h. Correctif : `estJourOuvreDemandes`. Test manquant : pastille un lundi de Pentecôte et un 24/12 après 12 h.
3. **Relances en jours** — `relances.ts:203-209`, `file-rappel.ts:139` (« Relance J+2 prévue le… »), `echeanceAlerteSuite` (`affectation-demande-regles.ts:156`) comptent encore avec `ajouterJoursOuvres` (Pentecôte chômée). Ces trois lecteurs sont cohérents entre eux, mais pas avec la fenêtre en minutes. À trancher : voulu (délai en jours) ou oubli. Rien n'est faux à l'écran tant que la même fonction écrit et lit.
4. **Lignes déjà enregistrées avant la mise en ligne** : `fenetre_rappel_fin_at` est stocké (ancien calendrier), mais l'écran mesure le temps restant avec le nouveau. Le 24/12 après 12 h (ou le 31/12), une fin stockée à 13 h–17 h s'affiche « 0 minute restante » alors que la reprise (filtre sur la date stockée) n'agit qu'à l'heure stockée. Touche seulement les demandes arrivées en fin de journée du 23/12 environ ; sans gravité, mais à savoir en cette période.
5. Garde de 30 jours dans `ajouterMinutesOuvrees` : sans changement.

## Tests manquants
Pastille Pentecôte/24-12 ; fenêtre qui traverse 24/12 puis 25/12 férié puis week-end (couvert) ; ligne ancienne stockée lue avec le nouveau calendrier ; changement d'heure du 28/03/2027 et du 31/10/2027 (le test de la PR n'en contient pas, mon essai manuel oui).
