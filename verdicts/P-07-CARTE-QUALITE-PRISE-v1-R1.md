VERDICT A CORRIGER sha=95a0c8cd (R1) : tests/briques/qualite-prise/evaluer.test.ts:41,154,132,138,144,194,230 — figer le texte EXACT de chaque conseil (luminosité trop clair/trop sombre, yeux trop haut/trop bas, crête, bruit de fond, cadrage, bruit du visage) et le résumé pour une entrée null/non-objet : 6 mutations non équivalentes survivent, dont deux conseils INVERSÉS (yeux, luminosité) que la suite laisse passer.

## Ce qui a été vérifié

- Tête : `95a0c8cd4345a5ec77a42b7bbe724a2599fa6dca` = 95a0c8cd attendu (tête inchangée).
- Diff `origin/master...origin/video/P-07-CARTE-QUALITE-PRISE-v1` : 5 fichiers **neufs**, +596 / −0,
  tous sous `src/briques/qualite-prise/**` et `tests/briques/qualite-prise/**`. Cohérent avec le nom
  de la branche. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`,
  `scripts/echecs-connus.json`, aucun secret. Aucun test de master modifié (aucun à « élargir » :
  aucune fiche fournie, et le diff n'en touche aucun).
- `npx vitest run tests/briques/qualite-prise` : **26/26 verts**.
- `npx eslint src/briques/qualite-prise tests/briques/qualite-prise` : 0 problème.
- `npx tsc --noEmit -p .` (8 Go de tas ; 4 Go → OOM) : 155 erreurs sur la branche, **aucune** dans
  `qualite-prise`. Elles sont préexistantes (120 × TS2307, modules absents de l'environnement
  `--ignore-scripts`) ; master actuel en rend 157, les écarts portent sur des fichiers que la branche
  ne touche pas (master a avancé depuis la base). Aucune erreur neuve.
- Installation : `pnpm install --frozen-lockfile` échoue sur le magasin par défaut (lecture seule,
  EROFS) ; relancée avec `--store-dir $TMPDIR/pnpm-store --ignore-scripts`, lockfile respecté.

## Lecture du code (exact, rien à redire sur le fond)

Seuils en constantes nommées, bornes conformes aux commentaires (bonne zone incluse ; ΔE00 3 et 4
inclus dans l'état dégradé ; sonie −20/−11 incluses dans « moyen »). La marge `1e-9` du cadrage
absorbe bien `0.5 − 0.35 = 0.15000000000000002`. `nombreFini` écarte NaN/±Infinity/non-nombres ;
`hdr` non booléen → « non-mesure ». Le `try/catch` de repli est couvert (getter piégé).

## Mutations (33 distinctes lancées à la main, une à la fois, fichier restauré après chacune)

**Tuées (26)** : chaque borne `<`/`<=`/`>`/`>=` de luminosité, bruit du visage, couleur de peau (3 et
4), sonie (−20, −16, −13, −11), crête, bruit de fond, yeux (0,25 et 0,45) ; retrait de la marge et
marge gonflée à 0,02 ; `Math.abs` retiré ; `isFinite` → `!isNaN` ; `hdr !== true → bon` ; `catch`
supprimé ; ordre cadrage/yeux inversé ; résumé « aucune mesure » ; pluriel forcé ; « moyen » couleur
sans conseil ; conseils crête et cadrage passés au tutoiement ; conseil sombre remplacé par « trop
clair ».

**Équivalente (1, non retenue)** : retirer `typeof valeur === "number"` de `nombreFini`
(`Number.isFinite` rejette déjà les non-nombres).

**Survivantes non équivalentes (6) — à tuer :**

1. `evaluer.ts` `evaluerYeux` : conseils « trop haut » / « trop bas » **inversés** → suite verte.
   La personne dont le visage est trop haut serait invitée à monter la caméra. Le test l.154
   ne vérifie que l'état, jamais le conseil.
2. `evaluer.ts` `evaluerLuminosite` : visage trop clair → conseil « Rapprochez-vous d'une fenêtre :
   le visage est trop clair. » (action inverse) → suite verte. Le test l.41 ne vérifie que
   `/trop clair/`, pas l'action. Figer les deux textes exacts.
3. `evaluer.ts` `evaluerBruitVisage` : conseil remplacé par `""` → suite verte. `not.toBeNull()`
   (l.57) et `toBeTypeOf("string")` + `length <= 120` (l.189-190) acceptent un conseil vide.
   Ajouter au minimum `length > 0` dans le test l.174, et le texte exact en l.53.
4. `evaluer.ts` `evaluerBruitFond` : « Coupez » → « Coupe » → suite verte.
5. `evaluer.ts` `evaluerYeux` : « Descendez » → « Descends » → suite verte.
   (4 et 5) Le test l.194 s'appelle « vouvoie dans tous les conseils » mais ne cherche que des
   pronoms (`tu|ton|ta|tes|toi|te`) : un impératif à la 2ᵉ personne du singulier passe. Soit figer
   le texte exact de chaque conseil (ce qui tue tout le lot 1-5), soit renommer le test pour qu'il
   ne promette que l'absence de pronoms de tutoiement.
6. `evaluer.ts` `evaluerQualitePrise` : garde `mesures && typeof mesures === "object"` retirée →
   suite verte (le `catch` rattrape `null.visage`). Mais le résumé change (« Aucune mesure
   disponible » → « Aucune mesure exploitable ») : le test l.230 « ne lève pas non plus pour une
   entrée nulle ou d'un autre type » ne vérifie que l'absence d'exception. Y ajouter le résumé
   attendu et les neuf « non-mesure » pour `null`, `3`, `"x"`.

## Remarques mineures (non bloquantes)

- `types.ts` : `visage.largeur` est déclarée et documentée mais aucun critère ne la lit. Soit un
  critère prévu manque, soit le champ est à retirer (ou à commenter « réservé »).
- `index.ts:4` : l'alias `evaluer` n'est importé par aucun test ni aucun appelant.
- Conseils de crête, bruit de fond et cadrage : aucun texte exact figé (seul l'état est testé).

## Pour passer OK

Un test par critère dégradé qui fige `conseil(...)` avec `toBe("<texte exact>")` (tue 1 à 5),
`length > 0` dans le test « tout à améliorer », et les assertions de résultat dans le test des
entrées null/non-objet (tue 6). Aucun changement de code de production requis.
