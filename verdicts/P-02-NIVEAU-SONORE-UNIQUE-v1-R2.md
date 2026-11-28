VERDICT OK sha=7e358563 (R2) — 4 fichiers (niveau-sonore.ts neuf, facecam-v4.ts, nettoyage-audio.ts, tests/rendu/niveau-sonore.test.ts) ; vitest 12 fichiers 71 verts + 1 rouge préexistant identique sur master ; tsc sans erreur neuve ; eslint 0 ; 8/8 mutations rougissent un test.

Relecteur R2 indépendant. Tête vérifiée : 7e358563d08ca9e0e0f1c4ec17d6eeaba23c03e2 (origin/video/P-02-NIVEAU-SONORE-UNIQUE-v1), un seul commit au-dessus de master.

## Diff (150 +, 27 -)

- `studio-rendu/src/operations/niveau-sonore.ts` (neuf, 44 l.) : CIBLE_LUFS -14, CRETE_DBTP -1.5, PLAGE_LRA 11, MARGES_PIC_AAC_DB, PREFIXE_FILTRE_LOUDNORM, cibleLoudnorm, MesureLoudnorm, filtreLoudnormMesure / filtreLoudnormFinal. Aucun accès disque.
- `facecam-v4.ts` : supprime ses copies locales et ré-exporte sous les anciens noms (CIBLE_LUFS_V4, PIC_VRAI_MAX_V4…). API publique inchangée ; les appelants (normaliserSonV4, sonConforme, tests/facecam-animee/son-v4.test.ts) compilent et passent sans modification.
- `nettoyage-audio.ts` : FILTRE_PERMIS et la recherche de la `loudnorm` lisent PREFIXE_FILTRE_LOUDNORM ("loudnorm=", aucun métacaractère regex : la RegExp construite équivaut à l'ancien littéral).
- Chaînes produites identiques à l'ancien code : le littéral `LRA=11` devient `${PLAGE_LRA}` = 11, même calcul `+(crête - marge).toFixed(2)`. Le test les compare à des littéraux pour 5 marges (1, 2, 4.5, 0.25, 5) et à la valeur par défaut, aussi via les ré-exports v4.
- Petit diff, cohérent avec le nom de branche. Rien sous .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json. Aucun secret.

## Tests lancés (dépendances : pnpm install --frozen-lockfile à la racine, npm ci dans studio-rendu pour remotion)

`npx vitest run tests/rendu/niveau-sonore.test.ts tests/facecam-animee/son-v4.test.ts` + les 10 fichiers de tests qui importent `operations/nettoyage-audio` (reel2-fin, image-video/brut-mp3, image-video/silences-bruit-de-fond, briques/voix-maitre/{mesure-v2,reference,mesure-v3}, montage-avocat-son, tableau/fins-par-reseau/raccord-voix, tableau/souffle-voix/souffle-voix, tableau/raccords-2/recette-voix)
→ 10 fichiers verts, 1 ignoré, 1 rouge ; 71 tests verts, 34 ignorés (ffmpeg / vraie prise absente), **1 rouge** :
`tests/briques/voix-maitre/mesure-v3.test.ts` « EMPREINTE de prise INCHANGÉE… ». **Préexistant** : rouge identique sur origin/master (même empreinte reçue), donc indépendant de la branche. Il n'est pas dans scripts/echecs-connus.json : à signaler à la session voix-maître, hors périmètre de P-02.

## tsc

`npx tsc --noEmit -p .` (avec --max-old-space-size=12000, sinon manque de mémoire à 4 Go sur master comme sur la branche) : 77 lignes d'erreurs, **sortie identique octet pour octet à celle de master** (remotion absent à la racine pour docs/formats/**, RouteContext/LayoutProps sans next typegen, deux tests antérieurs). Aucune erreur dans les fichiers touchés.

## eslint

Fichiers touchés : 0 erreur, 0 avertissement.

## Mutations (8, chacune remise par git checkout ; tête toujours 7e358563, arbre propre ; aucune poussée)

Chaque ligne liste les tests rouges EN PLUS de l'empreinte mesure-v3 préexistante.

1. niveau-sonore.ts `CRETE_DBTP - margeDb` → `+` : rougit « sans marge explicite… » et les 5 cas « marge N dB… octet pour octet ».
2. niveau-sonore.ts `PLAGE_LRA = 11` → `12` (borne) : « cible -14 LUFS, crête -1,5 dBTP, plage de sonie 11 LU » + les cas octet pour octet.
3. niveau-sonore.ts marge par défaut de la passe 1 `[0]` → `[1]` : « sans marge explicite… », « facecam-v4 · marge par défaut et marge explicite… », son-v4 « filtres purs… ».
4. facecam-v4.ts ré-export `CRETE_DBTP as PIC_VRAI_MAX_V4` → `CIBLE_LUFS as …` : son-v4 « filtres purs : cible -14 LUFS, pic ≤ -1,5 dBTP… ».
5. nettoyage-audio.ts condition inversée `!x.startsWith(PREFIXE_FILTRE_LOUDNORM)` : « la recette porte la porte : après le compresseur, avant la `loudnorm` », « paramètres de studio-rendu… graphe FFmpeg sûr ».
6. nettoyage-audio.ts garde supprimée (loudnorm retirée de FILTRE_PERMIS) : 5 tests de recette (graphe sûr, porte, « sans porte, le graphe est celui d'avant », deux entrées, voix seule).
7. niveau-sonore.ts `,aresample=48000` supprimé de la passe 2 : cas octet pour octet + son-v4 « sortie 48 kHz ».
8. studio-aligneur/aligneur/son.py `CRETE_DBTP = -1.5` → `-1.0` : « son.py vise la même cible et la même crête que le module ».
   Aucun trou trouvé.

## Remarques (non bloquantes)

- L'aligneur Python garde ses propres constantes (il ne peut pas importer du TS) ; le test verrouille la cohérence de CIBLE_LUFS et CRETE_DBTP. Sa plage `PLAGE_LU = 4.0` diffère de PLAGE_LRA = 11 (chaîne différente) et n'est pas verrouillée : la branche ne promet rien à ce sujet.
- Le module est rangé dans `operations/` alors qu'il ne porte aucune opération ; acceptable.
