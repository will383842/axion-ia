# Verdict — corrections de la PR 4205 après la relecture d'ensemble

**Tête corrigée : `432b8ceb320a8118f6cee099e826ea29aaaf95f4`** (`claude/avenant-2-11-parcours`, partie de `fc05703022`). La PR reste en brouillon, rien n'est fusionné, aucun rebase.

**Résultat : BON AVEC RÉSERVES** (réserves : voir « Reste »).

## Corrections

1. **« Mes documents » : titre et nom de fichier d'un avenant n° 2 (constat m1).**
   - `VueDocuments.tsx` lit maintenant le titre par `avenantAffiche`, qui suit la version enregistrée sur la ligne ; le nom du PDF suit aussi la version de la ligne (`Avenant-2.11-…`), jamais l'interrupteur.
   - Interrupteur éteint après un n° 2, toutes les pièces d'avenant restent listées (n° 1 compris), dès que la ligne en cours ou la dernière enregistrée est un n° 2.
   - Même défaut cherché ailleurs et corrigé : fiche de la console (libellé « Avenant n° 2 (PDF) » et « Dernier avenant (version …) » ne dépendent plus de l'interrupteur), téléchargement console par ligne (`lirePdfAvenant` accepte la ligne demandée, toujours bornée à l'apporteur). Vérifiés sans défaut : pièces jointes des e-mails (`nomsDesPieces` par version de la ligne), relance et enregistrement (`versionsDeLaLigne`), espace V10.
2. **Version montrée à l'aperçu = version en vigueur au clic (constat m2).**
   - « Proposer à tous » : bloc n° 2 (ou n° 1) avec l'interrupteur éteint depuis l'aperçu → refus avec une phrase claire, aucune écriture, aucun e-mail ; l'aperçu des éligibles refuse de même.
   - Proposition à un seul apporteur et renvoi : l'aperçu renvoie la version cible affichée, le clic la renvoie au serveur, qui la compare à la version en vigueur (proposition) ou à celle de la ligne (renvoi) et refuse sans rien envoyer si elle a changé.
   - Interrupteur éteint et aucune version transmise : comportement de `main`, inchangé. Aucun texte contractuel, aucune empreinte, aucune migration touchés.

## Tests réels

| Lancé                                                                                                                                                                                                            | Résultat                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests ajoutés (3 sur la version au clic, 1 sur « Mes documents »)                                                                                                                                                | rougissent sans la correction (vérifié en retirant les changements de `console.ts` et `VueDocuments.tsx`), verts avec                                               |
| Un test existant mis à jour (`bloc-avenant-2-11.spec.tsx`)                                                                                                                                                       | il figeait l'ancien libellé « Avenant 2.8 (PDF) » pour une ligne n° 2 ; il attend maintenant « Avenant n° 2 (PDF) », la ligne n° 1 gardant « Avenant 2.8 (PDF) »    |
| `src/features/apporteurs-reseau`, `src/app/apporteur/dossier`, `src/components/admin/apporteurs`, `tests/unit/ci`, `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` | 1 047 fichiers verts, 1 sauté ; 12 586 tests verts. 1 échec, déjà présent avant mes changements (voir Reste)                                                        |
| `tsc --noEmit`, ESLint et Prettier sur les fichiers touchés                                                                                                                                                      | verts                                                                                                                                                               |
| `next build --webpack` puis `pnpm bundle:check`                                                                                                                                                                  | verts : shell 129,47 / 139 kB, espace apporteur 105,64 / 110, somme publique 259,59 / 302, console 677,91 / 683 (+0,16 kB) ; partition exacte. Aucun plafond relevé |
| `pnpm bundle:apporteur`                                                                                                                                                                                          | vert                                                                                                                                                                |

## Reste

- `src/features/apporteurs-reseau/__tests__/securite-dossier.spec.ts` (« la signature enregistre sa version ») échoue déjà sur la tête de départ, sans mes changements ; non traité (hors périmètre, à examiner à part).
- Non corrigés, hors des deux points demandés : m3 (tableaux au clavier sur l'écran de signature, rendu 2.9 verrouillé), la version signée dans l'e-mail « avenant proposé » d'un n° 2 pour un apporteur 2.6 + n° 1, le commentaire orphelin de `avenant/page.tsx`.
- Non joués : Playwright (parcours 29) et le navigateur ; les conditions de mise en service C1 à C4 du verdict précédent restent valables.
