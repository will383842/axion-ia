# Verdict — tests manquants et deux retouches de l'avenant n° 2

**Verdict : BON AVEC RÉSERVES.** Les sept points sont faits et poussés. Les réserves sont des défauts trouvés en chemin, non corrigés (hors périmètre ou texte validé) : voir « Constats ».

## Tête relue

| Branche                     | Base                                          | Tête         |
| --------------------------- | --------------------------------------------- | ------------ |
| `claude/avenant-2-11-tests` | `claude/avenant-2-11-parcours` (`b4a6cf6a4f`) | `f4981112a1` |

PR #4210, en brouillon, base `claude/avenant-2-11-parcours`.

## Ce qui est fait

1. **Rendu réel des trois PDF du n° 2**, sans R2 ni doublure du moteur (`pdf-2-11-rendu-reel.spec.tsx`, 5 tests) : avenant avec certificat (version 2.9 → 2.11, « Cases de l'article 5 »), preuve avec les quatre cases (cochées ou non, « facultative » pour la quatrième), contrat 2.11 complet avec pied de page à l'empreinte, et la preuve du n° 1 inchangée (« Cases cochées de l'article 7 »). Le texte est lu par `pdftotext` ; sans cet outil, seules les vérifications de structure (en-tête, nombre de pages) jouent.
2. **Pièces jointes d'un n° 2 enregistré** (`pieces-2-11.spec.ts`, 9 tests) : trois pièces aux noms et clés propres au n° 2, contrat 2.11 (et non 2.8) rendu avec sa version, preuve avec les deux versions, aucune clé ni pièce du n° 1 touchée, refus qui nomment « contrat 2.11 », cas du contrat retouché après l'acceptation.
3. **Rendu de `BlocAvenant` allumé et de « Proposer à tous »** : `bloc-avenant-2-11.spec.tsx` (11 tests : n° 1 à proposer, n° 1 enregistré puis n° 2, n° 2 déjà proposé, rien à proposer, non éligible, lien PDF, rendu éteint inchangé ; deux blocs qui n'envoient chacun que leur numéro) et `liste-apporteurs-avenant-2-11.spec.tsx` (6 tests : la page de la liste, console ancienne et console V10, allumé = deux blocs dans l'ordre n° 1 puis n° 2, éteint = bloc unique d'avant).
4. **E-mail côté worker avec `versionCible`** (`email-worker-avenant-version-cible.spec.ts`, 5 tests) : le vrai processeur du worker avec le vrai moteur de gabarits ; propose, relance et enregistré rendent 2.11 ; sans `versionCible`, 2.8 comme avant.
5. **Retouche : libellé de la fiche** (`libelle-version-fiche.ts`, module pur ; `console.ts` lit en plus le dernier avenant enregistré, allumé seulement ; `[id]/page.tsx` l'écrit). Avec un n° 1 enregistré et un n° 2 proposé : « Contrat 2.6 → 2.8 (avenant du …) — avenant 2.11 proposé, en cours ». Éteint : le libellé d'avant, mot pour mot, et la lecture ne fait aucune requête de plus (testé). Tests : `libelle-version-fiche.spec.ts` (6) et 3 tests ajoutés à `console-2-11.spec.ts`.
6. **Retouche : date d'acceptation à l'écran.** Possible sans toucher au modèle figé ni à son empreinte : `remplirAvenantAccepte` reçoit un quatrième paramètre facultatif, utilisé par la seule page de lecture ; il affiche « date de votre acceptation ». Le texte figé dans la preuve est rempli au clic **sans** ce paramètre, avec la vraie date. Même règle pour la date de la grille du contrat 2.11 lu à l'écran (elle montrait la date du jour de lecture, que la preuve ne porte pas). Tests : `remplir-avenant-accepte.spec.ts` (3) et un test de page avec horloge simulée (page ouverte un jour, relue le lendemain : même écran).
7. **Scénario Playwright** `tests/e2e/apporteurs-ui/29-avenant-2-contrat-2-11.spec.ts` (+ `outillage/monde-avenant.ts`) : la console propose (aperçu puis confirmation), lecture à 360 px (axe, pas de débordement), trois cases au clavier avec la quatrième libre, acceptation, réouverture, refus au clavier. **Joué pour de vrai : 5/5**, voir « Jeu réel ».

## Jeu réel du scénario Playwright

Bac à sable local : Postgres 16 + pgvector, Redis, faux R2/ClamAV/SIRENE, `pnpm dev`, `APPORTEURS_CONTRAT_2_11=true`. Pour que l'interrupteur s'allume, il a fallu **ajouter localement, sans le commettre**, la phrase « trois ans à compter de » à la notice publique française (la garde de `contrat2_11Actif` l'exige) ; la modification est annulée, le dépôt n'en porte aucune trace. Résultat : 5 passés. La preuve en base porte `casesDetail` à `[true, true, true, false]` et un texte rempli sans la formule de lecture. Sans cette notice, la spec se saute avec son motif (elle ne rougit pas) : c'est le cas en CI.

## Essais de mutation (retrait de la garde, test rouge, garde remise)

| Garde retirée                                  | Tests en échec |
| ---------------------------------------------- | -------------- |
| certificat sans détail des cases               | 3              |
| clé du contrat sans la version                 | 2              |
| contrat joint toujours 2.8                     | 4              |
| noms de pièces du n° 1 pour le n° 2            | 2              |
| nom de l'avenant figé dans `BlocAvenant`       | 2              |
| numéro non transmis à « Proposer à tous »      | 2              |
| version en vigueur ignorée dans le libellé     | 3              |
| dernier enregistré non lu par la console       | 1              |
| date affichée ignorée (acceptation)            | 2              |
| date du jour dans la grille du contrat lu      | 1              |
| deuxième bloc de la liste pointé vers le n° 1  | 1              |
| `versionCible` ignorée par le gabarit d'e-mail | 4              |

Non muté : le scénario Playwright lui-même (ses garde-fous sont les mêmes que ceux des tests de composant ci-dessus).

## Constats (non corrigés)

1. **Titre du PDF avec « # » visible** — `src/features/apporteurs-reseau/avenant/acceptation-pdf.tsx:107`. Le découpeur ne reconnaît que les titres `## `, or le texte de l'avenant (n° 1 et n° 2) commence par `# Avenant n° …`. Le PDF imprime donc « # Avenant n° 2 — passage au contrat… » avec le dièse. Correctif : traiter aussi `# ` comme titre dans `blocs()` (la mise en page seulement, l'empreinte porte sur le texte). Pré-existant pour le n° 1.
2. **Contrat 2.11 joint avec ses champs non remplis** — `pieces.ts` (`rendreContratAvenantPdf({ texte: CONTRAT_V2_11_MARKDOWN })`). Le PDF joint à l'e-mail d'enregistrement contient `{{APPORTEUR_PARTIE}}`, `{{GRILLE_DATE}}`, etc., alors que l'écran montre le contrat rempli. C'est cohérent avec l'empreinte (celle du modèle) mais surprenant pour la personne. À trancher : joindre le modèle tel quel (et le dire), ou le contrat rempli (nouvelle empreinte à figer).
3. **Tableaux du contrat lu non atteignables au clavier** — conteneur `.overflow-x-auto` de `ContratLisible` (règle axe `scrollable-region-focusable`). Relevé à 360 px sur la page du n° 2 ; la spec Playwright écarte cette seule règle, avec un commentaire.
4. **Cases cochées avant l'hydratation perdues** — `AcceptationAvenant.tsx`. Cochées avant que React ne reprenne la main, elles sont remises à zéro (première exécution du scénario en échec, résolue par l'attente de `networkidle`). Même famille que le parcours 17 existant. Sur réseau lent, la personne peut croire avoir coché.
5. **`orchestrator-multi-axes.test.ts` rouge, sans lien** — échoue de la même façon sur `claude/avenant-2-11-parcours` sans nos changements.
6. **Rappel de la PR précédente, toujours vrai** : tant que la notice publique n'annonce pas « trois ans », `contrat2_11Actif()` reste faux même avec la variable posée ; le scénario n'est donc pas joué en CI.

## Tests lancés (résultats réels)

- Nouveaux fichiers, un par un : tous verts (5, 9, 11, 6, 5, 6, 3, et `console-2-11` 17/17).
- `src/features/apporteurs-reseau/avenant`, `src/app/apporteur/dossier/[id]/[jeton]/avenant` et `documents`, `src/components/admin/apporteurs/fiche`, `src/app/[locale]/(admin)/[adminPrefix]/apporteurs`, `src/server/queue/workers`, gabarits d'avenant : 229 fichiers verts sur 230 ; l'unique échec est le constat 5.
- `tests/unit/ci` en entier, avec `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts` et `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts` : 251 fichiers verts, 1 sauté, 2 295 tests.
- `tsc --noEmit`, ESLint et Prettier : passés par le crochet de commit (une première erreur de type dans mon test, corrigée). Les commits n'ont pas contourné les crochets.
- Playwright : 5/5 en bac à sable (voir plus haut).

## Garde-fous respectés

Aucune migration, aucun interrupteur allumé, aucun texte validé modifié (`TEXTE_AVENANT_2_11`, `CONTRAT_V2_11_MARKDOWN`, libellés des cases intacts). `signature.ts`, `contrat-v2-9.ts`, `contrat-v2-11.ts` et `contrat-pdf.tsx` non touchés. Aucun `.delete(` ajouté. Aucun montant ni secret dans le code.
