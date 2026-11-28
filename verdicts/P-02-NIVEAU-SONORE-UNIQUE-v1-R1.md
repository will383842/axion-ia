VERDICT A CORRIGER sha=bedaaf22 (R1) : studio-rendu/src/son/chaine.ts:198 — la chaîne de mesure `loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json` de preparerSon n'est figée par aucun test (mutation LRA=20→11 survit : 2 échecs = référence) ; ajouter un test nommé (ex. dans tests/cas-concret/rendu/sans-voix-son.test.ts, outils simulés) qui capture l'argument `-af` de la passe de mesure et le compare au littéral recopié de master.

## Contexte

- Dépôt : studio-axion-ia-public, branche `video/P-02-NIVEAU-SONORE-UNIQUE-v1`, tête `bedaaf2225fff756adffeef1741ac42afda9b346` (attendue : bedaaf22 — inchangée).
- Aucune fiche fournie (dépôt des plans privé) : diff jugé seul.
- Relecteur R1 : exactitude, régressions, cas limites, preuve par test nommé.

## Diff (6 fichiers, +226 / −30)

- `studio-rendu/src/operations/niveau-sonore.ts` (nouveau) : CIBLE_LUFS −14, CRETE_DBTP −1,5, PLAGE_LRA 11, MARGES_PIC_AAC_DB, PREFIXE_FILTRE_LOUDNORM, cibleLoudnorm, filtreLoudnormMesure/Final, type MesureLoudnorm.
- `facecam-v4.ts` : définitions retirées, réexportées sous les anciens noms (CIBLE_LUFS_V4, PIC_VRAI_MAX_V4…) — API publique conservée.
- `mixage.ts` : valeurs par défaut lues dans le module.
- `nettoyage-audio.ts` : FILTRE_PERMIS et la recherche de la `loudnorm` utilisent le préfixe partagé.
- `son/chaine.ts` : mesure de preparerSon avec la cible/crête du module, LRA=20 laissé littéral.
- `tests/rendu/niveau-sonore.test.ts` (nouveau).

Périmètre propre : rien sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Taille cohérente avec le nom de la branche.

## Ce qui a été lancé

- `pnpm install --frozen-lockfile` (racine) + `npm ci --ignore-scripts` dans `studio-rendu/` (sans lui, `tests/facecam-animee/son-v4.test.ts` ne charge pas : `remotion` introuvable).
- `npx vitest run` sur les 50 fichiers de test qui touchent loudnorm / facecam-v4 / mixage / nettoyage-audio / son/chaine / niveau-sonore : 6 échecs, **tous présents à l'identique sur origin/master** (e2e1-console-services n°17, r0-connexions ×3, r45-relecture couleurs, mesure-v3 « EMPREINTE de prise ») → aucune régression.
- `tests/rendu/niveau-sonore.test.ts` + `tests/facecam-animee/son-v4.test.ts` : 12 réussis, 1 sauté (test ebur128 réel, `ffmpeg` absent du poste — **non exécuté ici**).
- `npx tsc --noEmit -p .` (heap 6 Go) : ensemble d'erreurs de la branche ⊂ celui de master (comparaison sans n° de ligne : 0 erreur neuve ; aucune erreur dans les fichiers touchés ni dans le nouveau test).

## Mutations (jeu de 323 tests, référence = 2 échecs préexistants)

| Mutation | Résultat |
| --- | --- |
| M1 CRETE_DBTP −1,5 → −1,6 | 13 échecs — tuée |
| M2 PLAGE_LRA 11 → 12 | 11 échecs — tuée |
| **M3 chaine.ts `LRA=20` → `LRA=11`** | **2 échecs = référence — SURVIT** |
| M4 mixage défaut CIBLE_LUFS → CIBLE_LUFS+1 | 3 échecs — tuée |
| M5 PREFIXE `loudnorm=` → `loudnorm=x` | 15 échecs — tuée |
| M6 mixage `-14` réécrit en dur | 3 échecs — tuée (garde « une seule source ») |
| M7 passe 2 `aresample=48000` → `44100` | 10 échecs — tuée |

## À corriger

1. **`studio-rendu/src/son/chaine.ts:198`** — le commentaire promet « inchangée octet pour octet », rien ne le prouve. Le seul garde est la regex « pas de −14/−1,5 en dur », qui ne voit ni la LRA ni une expression du type `CIBLE_LUFS+1`. Les tests qui appellent preparerSon avec un vrai FFmpeg (d1-bruitages, souffle-voix) vérifient des niveaux mesurés, pas la chaîne. Ajouter un test nommé, par exemple « preparerSon · la passe de mesure garde loudnorm=I=-14:TP=-1.5:LRA=20 », avec les outils simulés comme dans `tests/cas-concret/rendu/sans-voix-son.test.ts`, qui capture l'argument `-af` de l'appel de mesure et le compare au littéral de master.

## Remarques (non bloquantes)

- La garde « une seule source » exempte `studio-rendu/src/controle-ffmpeg.ts:289` (`lufs: -14, creteVraieMaxDbtp: -1.5` en dur) ; le test l'admet en commentaire. Dette assumée, à reprendre dans un lot suivant.
- `son/chaine.ts` importe maintenant depuis `operations/` (couche bas niveau → couche opérations). Pas de cycle (`niveau-sonore.ts` n'importe rien), mais le module serait mieux placé sous `son/`.
- Le test de cohérence avec l'aligneur Python vérifie CIBLE_LUFS/CRETE_DBTP, pas la plage (`PLAGE_LU` de son.py) : c'est cohérent avec son nom.
- `tests/facecam-animee/son-v4.test.ts` (master) n'est pas modifié et passe toujours via les réexports : l'API v4 reste compatible.
