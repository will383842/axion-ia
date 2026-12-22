BON

# Relecture AU2 — données, interrupteurs, sécurité

Branche relue : `claude/au2-coherence-argent` (commits 921198fb, b2b9388f) contre `origin/main`. 10 fichiers, aucun code modifié par cette relecture.

## Points vérifiés

- **Migration / schéma** : aucune. Aucun fichier `prisma/` dans le diff.
- **Interrupteurs** : `src/server/equipe/interrupteurs.ts` n'est pas touché ; `equipe.rappels`, `equipe.relances_entreprise`, `equipe.invitation_auto`, `equipe.accord_provisoire_signature` gardent leur état par défaut (éteint). Seul changement de comportement : `equipe.rappels` est désormais AUSSI relu au départ des rappels 1 et 2 de l'invitation à créer sa page (`src/server/email/relecture-au-depart.ts:109-118`) — gardé éteint = retenu, rien ne part. Il s'ajoute à la lecture déjà faite à la programmation (`page-equipe-invitation.ts:297`). Pas de nouvelle voie d'envoi.
- **Lecture en échec** : `lireInterrupteursEquipe` rend « éteint » sur base indisponible et au build (`isStubBuild`) → le rappel est retenu. Comportement sûr.
- **Aucun nouvel e-mail** : pas de nouveau gabarit ni d'enfilage ; le changement ne fait que retenir davantage.
- **Isolement entre apporteurs** : `statutApresVigilance` (`src/features/apporteurs-reseau/commissions.ts:379-385`) ajoute `regimeApplicableAu(apporteurId, …)`, filtré par l'apporteur concerné ; pas de lecture croisée. Le changement rend la vigilance plus prudente (nouvelle commission comptée en TTC comme le cumul).
- **Stubs de build** : les deux pages (`formations/[slug]/page.tsx`, `qualiopi/sessions/[id]/page.tsx`) passent par `regimeTvaDepuisConfig(getQualiopiConfig(...))` ; sous `stub.invalid`, `findUnique` rend `null` → régime par défaut `assujetti`, aucune exception. Fonction pure, aucun appel nouveau à la base.
- **Message registre** (`controle-registre.ts:155`) : texte d'alerte console seulement, aucune donnée personnelle ajoutée.

## Remarques mineures (non bloquantes)

1. `src/server/email/relecture-au-depart.ts:101` — la docstring dit encore « Rappels (rang 1 et 2) et accord v2 : inchangés (rien de plus à lire) ». Correction : « Rappels (rang 1 et 2) : relecture de `equipe.rappels` ; accord v2 : inchangé ».
2. `src/server/email/relecture-au-depart.ts:111` — « Base muette : l'erreur remonte » est inexact pour `interrupteurEquipeActif` : l'erreur est avalée et l'interrupteur lu éteint, donc le rappel est clos « annulé » (sûr, mais pas réessayé). Correction : « Base muette : lu éteint, le rappel est retenu ».
3. `src/features/apporteurs-reseau/commissions.ts:381` — une requête de plus par appel de `statutApresVigilance` (boucles de `passage-quotidien.ts`). Négligeable, à garder en tête si le volume croît.

## Tests joués

- `pnpm install --frozen-lockfile` : OK.
- `vitest run` sur les specs touchées (vigilance-cumul-ttc, controle-registre-apporteurs, relecture-au-depart*, qualiopi/legal, commissions*) : 8 fichiers, 302 tests, verts.
- `vitest run src/server/email src/server/queue/workers src/server/equipe/__tests__` : 193 fichiers, 2708 tests, verts.
- `vitest run` sur les specs d'apporteurs-reseau liées à commissions / vigilance / registre / passage quotidien / avoirs / primes : 104 fichiers, 1764 tests, verts.
- `NODE_OPTIONS=--max-old-space-size=12288 tsc --noEmit -p .` : code 0.
