VERDICT A CORRIGER sha=44a1b819 (R1) : outils/mesures-facecam/avant-apres.mjs:659-662,685 — la promesse « plus de valeur inventée en mode réel » n'a AUCUN test (4 mutations sur 7 survivent, dont le retour du repli `?? avant.dureeSec`) ; mode réel = code 3 à chaque passage (alerte images inconditionnelle) ; tests/facecam/mesure-avant-apres.test.ts:298,311 ajoutent 2 erreurs tsc TS2352

# Relecture R1 — `video/P-01-MESURE-AVANT-APRES-v1b`, tête `44a1b819b44ebae8d3924600b116edcd3cd3e925`

Tête vérifiée : `44a1b819` (pas de changement). Aucune fiche fournie (dépôt des plans privé) : jugement sur le diff seul.

## Périmètre du diff

`git diff --stat origin/master...44a1b819` : 3 fichiers, +148 / −7.

- `docs/facecam/MESURE-PRISE-PARFAITE.md` (+12)
- `outils/mesures-facecam/avant-apres.mjs` (+21 / −6)
- `tests/facecam/mesure-avant-apres.test.ts` (+122 / −1)

Petit, cohérent avec le nom de la branche. Ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret. ✅

## Ce qui a été lancé

- `pnpm install --frozen-lockfile` (magasin local, `--ignore-scripts`) : OK.
- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` : **25/25 verts**.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=12000` ; sans ça, OOM sur master comme sur la branche) :
  master 155 erreurs, branche 156. Comparaison triée des erreurs : **une erreur corrigée, deux neuves** (détail plus bas).
- Mutations sur `avant-apres.mjs`, une par une, suite de tests relancée à chaque fois :

| #   | Mutation                                                              | Résultat                 |
| --- | --------------------------------------------------------------------- | ------------------------ |
| M1  | remettre `?? avant.dureeSec` sur `dureeApres` (mode réel)             | **SURVIT** (25/25 verts) |
| M2  | remettre `images: Math.round(dureeApres * FPS_REFERENCE)` (mode réel) | **SURVIT**               |
| M3  | retirer l'alerte « Nombre d'images « après » non mesuré »             | **SURVIT**               |
| M4  | retirer l'alerte « Durée « après » non mesurée »                      | **SURVIT**               |
| M5  | retirer `return 3` quand une alerte existe                            | tuée (1 échec)           |
| M6  | `new Set()` au lieu de `new Set(["rapport"])`                         | tuée (1 échec)           |
| M7  | retirer le `console.warn` du renommage « rapport »                    | **SURVIT** (mineur)      |

## Points à corriger

1. **La promesse principale du commit n'est pas prouvée** — `outils/mesures-facecam/avant-apres.mjs:658-662` et `:685`.
   Le commit s'intitule « plus de valeur inventée en mode réel », la doc (`MESURE-PRISE-PARFAITE.md`, section limites)
   le promet : « la valeur reste `null` avec une alerte, jamais remplacée par la durée « avant » … jamais estimé en
   `durée × 25` ». Aucun test ne l'exerce : M1 à M4 restent vertes. Le seul test en mode réel
   (« retourne un code non nul quand le rapport porte une alerte », l. ~289) n'appelle même pas `/son` (pas de
   `depotSon` dans le manifeste) et ne lit pas le rapport produit ; son code 3 vient de l'alerte « Passe image non
   appelée », qui existait avant ce commit.
   **À faire** : un test nommé par la promesse, en mode réel avec un client factice dont `/son` rend `ok` **sans**
   `dureeSec` (et un second où il rend `dureeSec`), qui vérifie dans le JSON écrit `dureeSecApres === null`,
   `imagesApres === null`, `comparaison.duree.conforme === null`, `comparaison.images.conforme === null` et la présence
   des deux alertes. `mesurerPrise` accepte déjà `options.client` : injectable sans réseau.

2. **Le mode réel rend 3 à chaque passage, par construction** — `avant-apres.mjs:662` pousse
   « Nombre d'images « après » non mesuré » **sans condition** dans tout rapport réel, et `principal` (l. ~745) rend 3
   dès qu'une alerte existe. Le code 0 documenté (« toutes les prises mesurées, aucune alerte ») est donc
   **inatteignable en réel** : le code de sortie ne distingue plus une prise saine d'une prise dégradée, ce qui vide
   le code 3 de son sens pour l'usage réel. **À faire** : soit séparer les « limites connues » (information) des
   alertes qui déclenchent le code 3, soit documenter explicitement que le réel sort toujours en 3 tant que
   le nombre d'images « après » n'est pas mesuré — et le figer par un test nommé.

3. **Deux erreurs de typage neuves dans le fichier de test** — `tests/facecam/mesure-avant-apres.test.ts:298` et `:311` :
   `TS2352: Conversion of type '{ STUDIO_ALIGNEUR_URL: string; }' to type 'ProcessEnv' may be a mistake`.
   Le commit annonce « typage » et corrige bien l'erreur de master (l. 168, `{}` → `ProcessEnv`), mais en ajoute deux.
   **À faire** : `as unknown as NodeJS.ProcessEnv`, ou un petit `env(...)` typé partagé par les tests.

4. (mineur) Le `console.warn` du renommage « rapport » (l. ~729), promis par la doc (« avec un avertissement »),
   n'a pas de test (M7 survit). Un `vi.spyOn(console, "warn")` dans le test de renommage suffit.

## Ce qui est bien prouvé

- Nom `rapport` réservé : test « renomme une prise nommée « rapport » au lieu d'écraser la synthèse » (tue M6).
- Codes de sortie 0 / 4 / 5 : tests nommés « retourne 0 … », « retourne 4 sans --sortie », trois « retourne 5 … ».
  Code 3 : tue M5 (mais voir point 2).
- Seuils de `construireRapport` (durée 0,1 s, images ±1, ΔE00 > 10, bruit) et bornes de `comparerNiveaux` /
  `comparerBruit` : tests aux bornes, nommés par la règle. Ils figent du comportement existant de master, pas du neuf.
- Simulation inchangée (estimation `durée × 25` laissée en simulation seulement, cohérent avec la doc).
