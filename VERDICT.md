ba976fa80a2d1af7a68513239ed9ef041a4af3ab BON AVEC RÉSERVES

# PR 4119 — les lecteurs de rappel lisent le calendrier des demandes, relecture du delta f65821ed..ba976fa8

Tête relue : `ba976fa8` (branche `claude/calendrier-demandes-2`). Ancien verdict : `verdict/4119` (BON AVEC RÉSERVES,
constats 1 à 5). Le delta est une seule fusion (`ba976fa8`) de la base `lecteurs-regime-appel` (`3e0924f0`, qui porte
#4030/#4031 et `main`), avec trois fichiers en conflit résolus à la main et deux retouches dans la fusion elle-même
(pastille de la console, test « 4 heures ouvrées »).

## Constats de l'ancien verdict

### 1 — conflit avec #4030 : TRAITÉ, résolu comme demandé

- `src/features/apporteurs-reseau/affectation-demande-regles.ts:32-34` : `finPriorite` = `heureLimiteGarde` (#4030) ; la
  ligne `ajouterMinutesOuvrees(..., calendrierDemandes)` de la PR a disparu, ses deux imports aussi.
- Test de la fin de priorité au 24/12 : version #4030 gardée (`affectation-demande-regles.spec.ts:47-50`, lundi 28/12
  11 h Paris), cohérente avec `heureLimiteGarde`.
- `src/lib/equipe/fenetre-rappel.ts:1-7` : commentaire « fenêtre INTERNE » de #4030 + calendrier de la PR, les deux
  présents ; `fenetre-rappel.ts` appelle toujours `calendrierDemandes`.
- `src/lib/equipe/__tests__/calendrier-demandes-lecteurs.spec.ts` : le cas « fenêtre et fin de priorité : même
  instant », devenu faux, est réécrit en « fin de fenêtre de rappel (240 min) » seule.
- Chevauchements : les six fichiers du commit propre de la PR ont été comparés à la fusion. `etat-rappel.ts`,
  `file-rappel.ts`, `fenetre-rappel.ts` gardent leurs appels au calendrier des demandes ; les deux fichiers
  `affectation-demande-regles*` prennent volontairement le côté #4030. Rien de perdu par ailleurs (tous les autres
  fichiers en commun sont identiques à la base fusionnée, qui les portait déjà).

### 2 — pastille #12 : TRAITÉ

- `src/server/equipe/demandes/console.ts:100-110` (`jourOuvreDe`) : `estMomentFermeDemandes` / `estJourOuvreDemandes`.
  Pentecôte travaillée, 24/12 et 31/12 fermés dès 12 h, avant 9 h un jour ouvré reste le jour même (le « moment fermé »
  ne regarde que le jour et la demi-journée des veilles). Tests ajoutés `console.spec.ts:98-104`.

### 3 — relances en jours : NON TRANCHÉ (peut attendre)

- Inchangé : `relances.ts:203-209`, `file-rappel.ts:142`, `affectation-demande-regles.ts:155` comptent toujours avec
  `ajouterJoursOuvres` (Pentecôte chômée). Cohérent entre eux. À faire trancher par Will : délai en jours civils
  ouvrés voulu, ou passage au calendrier des demandes.

### 4 — lignes enregistrées avant la mise en ligne : TOUJOURS VRAI (à savoir, cette semaine)

- `fenetre_rappel_fin_at` stocké avec l'ancien calendrier, temps restant mesuré avec le nouveau. Le 24/12 approche :
  une demande arrivée en fin de journée le 23/12, si la PR est en ligne entre-temps, peut afficher « 0 minute » avant
  l'heure stockée de reprise. Sans écriture fausse.

### 5 — garde de 30 jours : sans changement.

### Tests manquants (ancien verdict)

- Pastille Pentecôte et 24/12 : ajoutés. Changement d'heure : couverts par les cas du vendredi soir 26/03/2027 et
  29/10/2027 (`calendrier-demandes-lecteurs.spec.ts:45`, `:50`). Ligne ancienne relue avec le nouveau calendrier :
  toujours absente.

## Nouveau dans la fusion

- `tests/unit/equipe/pas-de-quatre-heures-ouvrees-montrees.spec.ts` (écrit dans la fusion, pas dans un commit à part) :
  refuse « 4 heures ouvrées » dans `src/app` et `src/components/equipe`. Vert. Nit : un test ajouté dans un commit de
  fusion se relit mal ; à l'avenir, un commit séparé.

## Ce qui bloque la fusion

- Rien.

## Ce qui peut attendre

- Constat 3 à trancher par Will. Constat 4 à garder en tête si la mise en ligne tombe avant le 24/12.

## Tests réellement joués (tête `ba976fa8`)

- `prisma generate` ; `tsc --noEmit` (`NODE_OPTIONS=--max-old-space-size=13000`) : 0 erreur.
- Vitest : `src/lib/equipe`, `src/server/equipe/demandes`, `affectation-demande-regles.spec.ts`, `tests/unit/equipe`,
  `src/app/apporteur/dossier/[id]/[jeton]/demandes` : 145 fichiers, 1 978 verts, 1 en attente.
- Aucun test Postgres lié à ce delta (fonctions pures et lectures simulées).
