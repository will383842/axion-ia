VERDICT A CORRIGER sha=7b372a60 (R1) : la branche part d'avant #1841 (P-01b) et ne fusionne plus — conflits dans outils/mesures-facecam/avant-apres.mjs (~l.606 et ~l.657-690) et docs/facecam/MESURE-PRISE-PARFAITE.md ; rebaser sur origin/master, trancher « images après = durée × fps réelle » (master, test « ne signale pas de changement d'images quand la cadence réelle est respectée » attend 360) contre « jamais estimé » (branche), garder une seule couture de test (`avantLocal` de master, pas `mesurerAvant` en plus), puis relancer tests et mutations.

# Relecture R1 — P-01-MESURE-AVANT-APRES-v1b

- Dépôt relu : `will383842/studio-axion-ia-public`, branche `video/P-01-MESURE-AVANT-APRES-v1b`.
- Tête vérifiée : `7b372a60ad909a8cde24b596f9f37f7bd8ac2408` (tête inchangée).
- Aucune fiche fournie (dépôt des plans privé) : je juge le diff seul.
- Code du Studio non modifié (lecture seule, clone jetable).

## 1. Périmètre du diff : conforme

`git diff --stat origin/master...origin/video/P-01-MESURE-AVANT-APRES-v1b` :

```
docs/facecam/MESURE-PRISE-PARFAITE.md    |  12 ++
outils/mesures-facecam/avant-apres.mjs   |  34 +++--
tests/facecam/mesure-avant-apres.test.ts | 251 ++++++++++++++++++++++++++++++-
3 files changed, 286 insertions(+), 11 deletions(-)
```

Le diff est petit et colle au nom de la branche. Il ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret.

## 2. Ce qui a été lancé sur la tête 7b372a60

- `pnpm install --frozen-lockfile` (avec un magasin pnpm local, `--ignore-scripts`) : OK.
- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` : **29/29 verts**.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=10240` ; sans ce réglage, master comme la branche tombent en OOM à 4 Go) :
  - branche : 154 erreurs ; tête de master : 157 ;
  - **aucune erreur neuve** ;
  - deux erreurs `TS2345 ProcessEnv` du fichier de test disparaissent grâce aux `as NodeJS.ProcessEnv` ;
  - la troisième (`tests/pinterest/s2s3-…`) vient de l'avance de master, pas de la branche.

### Mutations (8 appliquées l'une après l'autre, fichier restauré après chacune)

| Mutation                                                   | Effet               |
| ---------------------------------------------------------- | ------------------- |
| M1 : rétablir `?? avant.dureeSec` (repli durée)            | 1 test rouge ✅     |
| M2 : rétablir images = durée × 25                          | 3 tests rouges ✅   |
| M3 : `return 3` → `return 0`                               | 2 tests rouges ✅   |
| M4 : `new Set(["rapport"])` → `new Set()`                  | 1 test rouge ✅     |
| M5 : retirer le `console.warn` du renommage                | **0 test rouge** ❌ |
| M6 : retirer l'alerte « Durée après non mesurée »          | 1 test rouge ✅     |
| M7 : retirer l'alerte « Nombre d'images après non mesuré » | 4 tests rouges ✅   |
| M8 : ignorer la couture `options.mesurerAvant`             | 1 test rouge ✅     |

Pris isolément, le code de la branche est bien couvert par ses tests, à une exception près (M5).

## 3. Bloquant : la branche est périmée et contredit master

Depuis la base de la branche, master a fusionné **#1841 « P-01b : corrections de la mesure avant/après (cadence, HDR, alertes, tests) »**. Cette PR modifie les trois mêmes fichiers.

Essai `git merge --no-commit origin/master` sur 7b372a60 : **CONFLICT** dans `outils/mesures-facecam/avant-apres.mjs` et dans `docs/facecam/MESURE-PRISE-PARFAITE.md`. Le fichier de test fusionne sans conflit textuel, mais les deux versions se contredisent sur le fond.

1. **Images « après ».**
   - master (#1841) : `images = Math.round(dureeApres * avant.fps)`, avec la cadence réelle lue par ffprobe. Son test « ne signale pas de changement d'images quand la cadence réelle est respectée » attend `imagesApres === 360` (12 s × 30 fps).
   - branche : les images « après » ne sont jamais estimées (`null` + alerte). Ses tests « le nombre d'images après n'est jamais estimé » et « durée rendue : … le nombre d'images reste inconnu » attendent `null`.
   - **Après fusion, l'un des deux jeux de tests est forcément rouge.** Il faut choisir une règle, et la doc doit dire la même chose (la doc de master parle de « cadence réelle », celle de la branche de « jamais estimé »).
2. **Durée « après ».** master garde le repli `?? avant.dureeSec`, que la branche retire. C'est le même conflit de règle sur la ligne `const dureeApres = …`.
3. **Deux coutures de test pour le même besoin.** master ajoute `options.avantLocal` (un objet), la branche ajoute `options.mesurerAvant` (une fonction) et `principal(argv, env, dependances)`. Garder une seule couture : celle de master, en l'étendant à `principal` si besoin.
4. **Codes de sortie et alertes de master.** #1841 ajoute une alerte systématique « ΔE00 peau : méthodes de mesure différentes … » dès que la peau avant et la peau après sont mesurées, c'est-à-dire le cas normal en réel. La branche ajoute aussi une alerte « images après non mesurées » en réel. Avec la nouvelle règle « code 3 dès qu'une alerte » (`avant-apres.mjs`, fin de `principal`), **le mode réel ne peut plus jamais rendre 0**. Après rebase, décider si ces alertes « informatives » doivent compter pour le code 3. Sinon, la doc « `0` : toutes les prises mesurées, aucune alerte » décrit un état inaccessible en réel.

## 4. Points secondaires, à corriger dans la même reprise

- **Avertissement de renommage non testé (M5).** La doc promet « renommée (`rapport-2.json`) avec un avertissement », mais aucun test n'espionne `console.warn`. Ajouter `vi.spyOn(console, "warn")` au test « renomme une prise nommée « rapport » au lieu d'écraser la synthèse ».
- **Code 5 « manifeste illisible ».** La doc le liste parmi les cas du code 5 (`MESURE-PRISE-PARFAITE.md`, section « Codes de sortie »), mais aucun test ne le couvre. Ajouter un test avec un `--adresses` qui pointe vers un JSON invalide.
- **Test dépendant du réseau.** « retourne un code non nul quand le rapport porte une alerte » passe `STUDIO_ALIGNEUR_URL: "http://studio-aligneur:4200"` sans faux client. Il instancie donc le vrai client HTTP et lance FFmpeg/ffprobe sur un fichier bidon. Il passe ici parce que la résolution DNS échoue tout de suite ; sur une machine où le nom se résout ou met du temps à échouer, il devient lent ou instable. Utiliser le faux client (`dependances.client`) comme dans le test « code de sortie 3 quand la durée est mesurée … ».
- **Doc contre code.** La doc affirme : « Le nombre d'images « après » n'est rendu par aucune route appelée ». Or le code lit `passe.resultat.images` et un test (valeur 601) prouve qu'il le reprend. Soit cette clé existe dans le contrat `/image` et la phrase est fausse, soit elle n'existe pas et la lecture est du code mort. Aligner les deux, et nommer le champ du contrat s'il existe.

## 5. Ce qui est juste et à garder lors de la reprise

- Le nom `rapport` est réservé, avec un suffixe stable (`base` calculé une fois). C'est prouvé par le test « renomme une prise nommée « rapport » … » et par M4.
- Les bornes de seuil sont testées des deux côtés : durée 0,1 s, images ±1, ΔE00 10, bruit égal, crête −1 dBTP incluse.
- Les codes 4 et 5 (sans `--sortie`, `--reel` sans URL, URL invalide, vidéo absente) ont chacun un test nommé.
