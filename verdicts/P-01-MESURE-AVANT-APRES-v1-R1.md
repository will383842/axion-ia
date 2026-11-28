VERDICT A CORRIGER sha=7c28c20f (R1) : tests/facecam/mesure-avant-apres.test.ts:168 erreur tsc neuve (TS2345, `{}` → ProcessEnv : typer `{} as NodeJS.ProcessEnv`) ; outils/mesures-facecam/avant-apres.mjs:659 et :682 durée/images « après » inventées en mode réel (repli sur la durée avant, images = durée × 25) ; 15 mutations sur 16 survivent (alertes, codes de sortie, mode réel sans aucun test)

Relecteur R1 — exactitude, régressions, cas limites. Tête vérifiée : `7c28c20f6e47f480920b97def39de9e7356f3cf8` (pas de « TÊTE CHANGÉE »).
Aucune fiche fournie (dépôt des plans privé) : le diff est jugé seul.

## Périmètre du diff (conforme)

`git diff --stat origin/master...origin/video/P-01-MESURE-AVANT-APRES-v1` : 3 fichiers neufs, 1 104 lignes ajoutées, 1 commit.

- `docs/facecam/MESURE-PRISE-PARFAITE.md` (+157)
- `outils/mesures-facecam/avant-apres.mjs` (+746)
- `tests/facecam/mesure-avant-apres.test.ts` (+201)

Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**` ni `scripts/echecs-connus.json`. Aucun secret. Aucun code de production modifié. Le contenu correspond au nom de la branche (mesure avant/après de la prise face caméra). Le diff reste ciblé, mais il n'est pas petit : 746 lignes pour un outil lancé à la main.

## Ce qui a été lancé

- `pnpm install --frozen-lockfile` : OK.
- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` : **12/12 verts**.
- `npx eslint` sur les deux fichiers .mjs/.ts : aucune remarque.
- `npx tsc --noEmit -p .` (heap 12 Go ; le heap par défaut tombe en OOM, sur master comme sur la branche) : **154 erreurs sur master, 155 sur la branche**. Le diff des listes triées donne une seule erreur neuve :
  `tests/facecam/mesure-avant-apres.test.ts(168,63): error TS2345: Argument of type '{}' is not assignable to parameter of type 'ProcessEnv'.`

## Défauts à corriger

### 1. Erreur tsc neuve — `tests/facecam/mesure-avant-apres.test.ts:168`
`principal([prise, "--sortie", sortie], {})` : écrire `{} as NodeJS.ProcessEnv`, ou documenter `env` en JSDoc dans le .mjs. La consigne demandait « aucune erreur neuve ».

### 2. Mode réel : la durée et le nombre d'images « après » sont inventés — `outils/mesures-facecam/avant-apres.mjs:659` et `:682`
- `:659` `dureeApres = … son.resultat?.dureeSec … ?? avant.dureeSec` : si `/son` échoue ou ne renvoie pas `dureeSec`, la durée après PREND la durée avant, et le rapport annonce `duree: { ecartSec: 0, conforme: true }`. C'est l'inverse de la promesse du fichier (« Aucune donnée inventée », « `null` ne devient pas 0 »). Il faut rendre `null`, donc « non mesuré ».
- `:682` `images = Math.round(dureeApres * FPS_REFERENCE)` : le nombre d'images après est calculé à partir d'une durée audio, pas mesuré. Le nombre avant vient de `nb_frames` (fréquence d'origine). La passe image (`studio-aligneur/aligneur/image.py`, préparation « 25 i/s ») ré-échantillonne à 25 i/s. Résultat : **toute prise à 30 ou 60 i/s (cas iPhone, cité par la doc) déclenche à tort l'alerte « Le nombre d'images change après la retouche. »**. Il faut soit mesurer le fichier après, soit comparer en durée seulement, soit ramener l'avant à 25 i/s. En tout cas, `null` si rien n'est mesuré.
- **Preuve par exécution.** `ffprobe` simulé : 10 s, 30 i/s, `nb_frames` 300 ; `ffmpeg` absent. Client factice : `/son` en échec, passe image OK. Appel de `mesurerPrise(…, { reel: true })`. Sortie :
  `dureeSecApres: 10, duree: { ecartSec: 0, conforme: true }, imagesAvant: 300, imagesApres: 250, alertes: ["La route /son a échoué : panne son", "Le nombre d'images change après la retouche.", …]`.
  La durée est déclarée conforme alors qu'elle n'a pas été mesurée, et l'alerte d'images est fausse.
- Même famille de défaut, en simulation (`:570-572`) : `?? CIBLE_LUFS`, `?? -1.5` et `?? avant.dureeSec`. C'est acceptable seulement parce que tout y est factice ; à commenter.

### 3. Comportements ajoutés sans test qui le prouve (mutations)
Seize mutations ont été appliquées une à une sur `avant-apres.mjs`, avec relance du fichier de test. **15 survivent, 1 seule est tuée** (`imageApres` mis à `null`) :

| Mutation | Résultat |
| --- | --- |
| alerte « visage plus bruité » supprimée (`:507`) | SURVIT |
| alerte « durée change » supprimée (`:514`) | SURVIT |
| alerte « nombre d'images change » supprimée (`:515`) | SURVIT |
| alerte ΔE00 > 10 supprimée (`:517`) | SURVIT |
| alerte « ΔE00 non mesuré » supprimée (`:516`) | SURVIT |
| tolérance de durée 0,1 s → toujours conforme (`:504`) | SURVIT |
| CIEDE2000, branche chroma nulle (`:110`) | SURVIT |
| code de sortie 4 (arguments) → 0 (`:710`) | SURVIT |
| code de sortie 5 (mesure interrompue) → 0 (`:741`) | SURVIT |
| dédoublonnage des noms de rapport (`:723`) | SURVIT |
| route en `echec` ignorée (`executerRoute`, `:307`) | SURVIT |
| adresse signée exigée en réel (`:609`) | SURVIT |
| `STUDIO_ALIGNEUR_URL` exigée avec `--reel` (`:285`) | SURVIT |
| filtre de tons chair (`:378`) | SURVIT |
| détection HDR locale (`:344`) | SURVIT |
| `imageApres` des six instants → `null` | tuée |

Tests à ajouter, chacun avec un nom qui dit la promesse :
- « alerte quand le visage est plus bruité / la durée change / l'écart de peau dépasse 10 / le ΔE00 manque » : appeler le rapport avec des valeurs connues. Il faut exporter `construireRapport` ou passer par `mesurerPrise` avec un client factice.
- « le mode réel ne fabrique ni durée ni nombre d'images quand /son échoue » (défaut 2) : client factice + `ffprobe` simulé, ou injection de la mesure locale.
- « le mode réel refuse une prise sans adresse signée » et « --reel sans STUDIO_ALIGNEUR_URL rend le code 5 ».
- « une route en échec devient une alerte, jamais une exception » : `creerFacecamSimule({ routesEnPanne: ["son"] })` existe déjà pour cela.
- « deux prises de même nom n'écrasent pas leur rapport » (`-2`).
- « arguments invalides → code 4 ».
- un couple Sharma avec chroma nulle (table 1, ex. paires 7 à 16).

Aujourd'hui, **tout le chemin `--reel` (≈ 230 lignes) n'a aucun test**, alors qu'il est testable sans réseau avec un client factice. La doc écrit « Non testé en CI » ; c'est vrai pour le conteneur, mais pas une raison pour la logique de rapport.

## Remarques secondaires (non bloquantes à elles seules)
- `:661-665` : en repli, `deltaE00PeauMoyen` reçoit `mesures.deltaE00Peau`, qui est un écart au **Look Will** et non un écart avant/après. L'alerte le dit, mais le champ porte le même nom. Mieux : un champ séparé (`deltaE00PeauVsReference`).
- `:296` : la JSDoc dit « Ne lève jamais », mais une exception de `client.soumettre` / `suivre` remonterait. Le client HTTP actuel ne lève pas ; garder un `try/catch` rendrait la promesse vraie.
- En réel, le ΔE00 compare une peau « avant » locale (filtre chair, bande 9:16, moyenne Lab) à une peau « après » du conteneur (points du visage, médiane). La doc l'avoue (« indicative ») ; à garder en tête pour la lecture des chiffres.

## Conclusion
Périmètre propre, fonctions pures correctes sur les valeurs de Sharma. Mais il y a une erreur de types neuve, une donnée inventée en mode réel (contraire à la promesse écrite du fichier), une alerte fausse pour toute prise qui n'est pas à 25 i/s, et 15 comportements sur 16 non tenus par un test. **À CORRIGER.**
