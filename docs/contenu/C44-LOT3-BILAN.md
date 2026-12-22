# C44, lot 3 : l'essai de la chaîne souple et l'affichage du coût (bilan)

Branche `blog/c44-lot3-essai`. Section du plan : § 3.4 (renvoie aux § 5 et § 6).

## Fait

- **`scripts/contenu/essai-chaine-souple.ts`** (lancé à la main, jamais par la CI) :
  - choisit 5 titres parmi les 200 du catalogue 2027 (`docs/contenu/titres-2027-priorite.csv`) : `--ids=C496,C497,…` ou tirage à graine fixe (`--graine=44` par défaut, `--nombre=5`) ;
  - fait passer chaque titre dans `lancerContenu`, avec des ports d'écriture **en mémoire** : aucune écriture de publication, aucun appel au worker de publication, aucune écriture en base (réservation et solde du coût sont aussi en mémoire) ;
  - affiche par article : coût en $ (tarif existant, `computeCost` via `creerAppelModeleChaine`), jetons entrée/sortie, nombre de réécritures, problèmes de FOND, avertissements de FORME, puis le total ;
  - **`PLAFOND_ESSAI_USD = 3`, en dur** (un argument ne peut que le resserrer). Atteint, le script s'arrête proprement et liste les titres restants ; en mode vrai, un appel est aussi refusé en cours d'article (`PlafondAtteintError`) quand la dépense du titre dépasse le budget restant ;
  - **`--sec` (défaut)** : appels simulés, ni réseau, ni clé, ni base. **`--vrai`** : vrais appels payants, clé lue dans l'environnement du processus ;
  - écrit `docs/contenu/C44-ESSAI-RESULTAT.md` (option `--sortie`) : tableau « Publiés avec avertissements » (identifiant, titre, coût, avertissements de forme, verdict « publiable » ou « retenu pour le FOND »), retenus pour le FOND, coût total et médiane, reste à faire si plafond. Ni nom de client, ni adresse de console ;
  - code de sortie 1 si un titre est abandonné pour une raison de FORME (anomalie, comme le demande le § 6).
- **`tests/unit/contenu/essai-chaine-souple.spec.ts`** (10 tests, mode sec) : catalogue de 200 titres tous présents au plan, tirage reproductible, plafond en dur, arrêt et liste du reste, budget transmis, verdicts (FOND / forme), format du résumé (colonnes, pas d'URL ni « console »), aucun `fetch` en mode sec.
- `tsc --noEmit` (12 Go) propre, eslint et prettier propres, spec verte.

## Reste

- **Le pilote lance l'essai payant** : `pnpm tsx scripts/contenu/essai-chaine-souple.ts --vrai` (clé Anthropic dans l'environnement). Je ne l'ai pas lancé. Le fichier `C44-ESSAI-RESULTAT.md` n'est volontairement pas commité : un résultat simulé ne doit pas passer pour l'essai.
- La liste « Publiés avec avertissements » **dans la console** et l'affichage « coût / plafond » dans la ligne du journal (§ 5) ne sont pas faits : cette tâche ne couvrait que le script et son résumé. Les lots 1 et 2 laissent les avertissements dans `correctionsARelire`, `reviewNotes` et le journal.

## Non vérifié

- Aucun appel réel : le chemin `--vrai` n'est vérifié que par typage. Points à surveiller au premier lancement : la porte est évaluée sans le contexte réel (liens, page propriétaire, corps déjà publié, non branchés : « indisponible ») ; la carte des requêtes n'est pas chargée (`urlCouvrante` et `pageProprietaire` rendent `null`), donc le brief peut différer de la production ; `testerLien` fait de vraies requêtes réseau.
- Le classement FOND / FORME d'une correction à relire se fait sur le premier mot de son libellé, comparé à `CODES_FOND` : un libellé en phrase libre est compté en FORME. Une issue `relectureObligatoire` compte, elle, comme FOND.
- Le plan évoquait « un type de gabarit par titre » : le choix aléatoire ne le garantit pas ; utiliser `--ids` pour le contrôler.

## Risques

- `--vrai` coûte jusqu'à 3 $ (plafond global en dur) ; le plafond par article de la chaîne (1,50 $, lot 1) s'applique en plus.
- Le hook pre-commit lance `tsc` : il faut `NODE_OPTIONS=--max-old-space-size=12000` pour commiter sur une machine à mémoire limitée.
- Aucun drapeau de prod, aucune migration, aucun fichier interdit touché.
