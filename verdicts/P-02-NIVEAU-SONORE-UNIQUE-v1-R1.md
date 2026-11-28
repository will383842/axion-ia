VERDICT A CORRIGER sha=802e13e8 (R1) : tests/rendu/niveau-sonore.test.ts:102 figer MARGES_PIC_AAC_DB=[1,2,3,4,5] (mutation [1,2,3,4] survit) ; studio-rendu/src/operations/nettoyage-audio.ts:88 FILTRE_PERMIS réécrit sans test qui refuse un filtre `loudnorm=` porteur d'injection (mutation `loudnorm=.+` survit) — ajouter ce refus à tests/tableau/raccords-2/recette-voix.test.ts:87

# Relecture R1 — video/P-02-NIVEAU-SONORE-UNIQUE-v1 @ 802e13e86275a68db211b49f55a08718fda39eae

Tête vérifiée : `802e13e8` (pas de changement de tête). Aucune fiche fournie : le diff est jugé seul.

## Périmètre du diff (origin/master...branche)

7 fichiers, +236 / −30 : `studio-rendu/src/operations/{niveau-sonore.ts (nouveau), facecam-v4.ts, mixage.ts, nettoyage-audio.ts}`,
`studio-rendu/src/son/chaine.ts`, `tests/rendu/niveau-sonore.test.ts` (nouveau), `tests/cas-concret/rendu/sans-voix-son.test.ts` (+1 test).
Rien sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Le diff est petit et colle
au nom de la branche (une seule source pour la cible sonore). L'API publique de `facecam-v4.ts` est gardée par réexport.

## Ce qui est prouvé

- Les chaînes `loudnorm` des passes 1 et 2 sont identiques octet pour octet à l'ancien code : 5 marges dont 0,25 et 4,5,
  comparées à des littéraux, à la fois par le module et par les réexports v4.
- `preparerSon` garde `loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json` (nouveau test dans sans-voix-son ; LRA=20 n'est pas PLAGE_LRA, c'est voulu et commenté).
- `reglagesMixage({})` est inchangé (test existant r5-operations:35).
- Les valeurs sont les mêmes que dans `studio-aligneur/aligneur/son.py` (CIBLE_LUFS=-14.0, CRETE_DBTP=-1.5).
- Une garde refuse tout `-14` / `-1.5` en dur dans `studio-rendu/src` hors du module.

## Commandes lancées

- `npx vitest run tests/rendu/niveau-sonore.test.ts tests/cas-concret/rendu/sans-voix-son.test.ts` → 13/13 verts.
- vitest sur les 54 fichiers de tests qui importent les modules touchés ou parlent de `loudnorm` / `argumentsRecette` :
  462 verts. **6 échecs, tous présents sur origin/master aussi** (vérifié en rejouant ces tests sur master) :
  mesure-v3 « EMPREINTE de prise », r45-relecture « couleurs de la miniature », e2e1-console-services n° 17, r0-connexions ×3.
  Aucun ne touche le son. (`son-v4.test.ts` a besoin des dépendances de `studio-rendu/`, installées par `npm ci` dans ce dossier.)
- `npx tsc --noEmit -p .` (racine, avec `--max-old-space-size=12000`, sans quoi tsc manque de mémoire) : 43 erreurs sur la branche, 44 sur master,
  **aucune nouvelle** (diff des listes triées : seule une erreur de master, dans `tests/facecam/mesure-avant-apres.test.ts`, est absente).
  `studio-rendu` : `tsc --noEmit -p .` → 0 erreur des deux côtés.

## Mutations (comparées aux 6 échecs de base)

| #       | Mutation                                                                                          | Résultat                                    |
| ------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| M1      | CIBLE_LUFS -14→-13                                                                                | tuée (son-v4, sans-voix-son, r5-operations) |
| M2      | CRETE_DBTP -1.5→-1                                                                                | tuée                                        |
| M3      | PLAGE_LRA 11→12                                                                                   | tuée (niveau-sonore, son-v4)                |
| M4      | chaine.ts LRA=20→11                                                                               | tuée (sans-voix-son)                        |
| M5      | chaine.ts TP→-2                                                                                   | tuée (sans-voix-son)                        |
| M6      | mixage : défaut lufs = CRETE_DBTP                                                                 | tuée (r5-operations)                        |
| M7      | FILTRE_PERMIS sans l'alternative loudnorm                                                         | tuée (recette-voix, raccord-voix)           |
| M8      | PREFIXE_FILTRE_LOUDNORM = "loudnorm=x"                                                            | tuée                                        |
| M9      | nettoyage : findIndex du préfixe ne trouve jamais                                                 | tuée (souffle-voix, recette-voix)           |
| M10     | marge par défaut de la passe 2 = MARGES[1]                                                        | tuée (niveau-sonore)                        |
| M11     | mixage : `-1.5` réécrit en dur                                                                    | tuée (garde « une seule source »)           |
| M14     | chaine.ts : `TP=-1.5` réécrit en dur                                                              | tuée (garde « une seule source »)           |
| **M12** | **MARGES_PIC_AAC_DB [1,2,3,4,5] → [1,2,3,4]**                                                     | **SURVIT**                                  |
| **M13** | **FILTRE_PERMIS : `${PREFIXE_FILTRE_LOUDNORM}[A-Za-z0-9=:.-]+` → `${PREFIXE_FILTRE_LOUDNORM}.+`** | **SURVIT**                                  |

M12 et M13 survivent aussi sur origin/master (même mutation appliquée à l'ancien code, mêmes 4 fichiers de tests verts) : ces trous
existaient déjà. Mais la branche **réécrit justement ces deux lignes** (elle déplace la constante, et elle construit dynamiquement
la regex de sécurité) et promet une refactorisation pure. Ce qu'elle déplace ou réécrit, elle doit le verrouiller.

## À corriger (tests seulement, aucun changement de code requis)

1. **`tests/rendu/niveau-sonore.test.ts:102`** — dans « niveau sonore · constantes », ajouter
   `expect(MARGES_PIC_AAC_DB).toEqual([1, 2, 3, 4, 5])` (importé de `niveau-sonore`), et idéalement l'égalité de référence avec
   le réexport de `facecam-v4`. Aujourd'hui retirer une marge (donc une tentative de rattrapage du pic AAC dans `normaliserSonV4`)
   passe inaperçu.
2. **`studio-rendu/src/operations/nettoyage-audio.ts:88`** — la seule barrière contre l'injection dans le graphe FFmpeg est
   maintenant une `new RegExp(...)` construite depuis une constante exportée. Ajouter, à côté de
   `tests/tableau/raccords-2/recette-voix.test.ts:87`, un cas nommé du type « un filtre loudnorm porteur d'un autre filtre est
   refusé » : `filtres: "loudnorm=I=-14:TP=-2.5[x];amovie=/etc/passwd"` (et une variante avec espace ou `'`) → `toThrow(/non permis/)`.
   C'est ce test qui tue M13.

## Remarque (non bloquante)

- La garde « une seule source » met `studio-rendu/src/controle-ffmpeg.ts:289` en exception (`lufs: -14, creteVraieMaxDbtp: -1.5`
  en dur). L'exception est nommée et justifiée dans le test, mais la promesse « une seule source » n'est donc pas encore entière.
  Un suivi qui fait importer CIBLE_LUFS / CRETE_DBTP à ce harnais permettrait de retirer l'exception.
