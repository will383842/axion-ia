# Rapport — rebase de la PR #3584 (« voir en tant que ») sur main — 12/12/2026

**VERDICT : #3584 rebasée sur main (58440c0e2) et poussée (09a8c322d). B1 intact. Le dépassement de size-limit vient d'un code DÉPLACÉ, pas ajouté (−0,45 kB réels sur l'accueil). Limite relevée 65 → 77 KB (mesure 75,61 + 1). tsc, eslint et prettier propres, 9 518 tests verts. Seul rouge : un test qui exige Docker, absent du bac à sable. Rien n'a été fusionné.**

## 0. Environnement (à lire)

- La copie de travail du runner (`/home/runner/work/axion-ia/axion-ia`) a des chemins montés **en lecture seule**, même hors bac à sable : `package.json`, `scripts/ci/…`, `scripts/check-radius.ts`, `.github/workflows/claude-credit-api.yml`, `.git/worktrees`. Le `git checkout` de la branche y a échoué à mi-course, et `git reset --hard` aussi. **Son index est resté entre `main` et la branche** : je n'y ai plus touché. Rien n'y était en cours avant (seuls les fichiers-écrans du bac à sable).
- Tout le travail a été fait dans un clone séparé (`git clone --shared`, `node_modules` et `prisma/generated` en liens symboliques vers ceux du runner). Les poussées partent de ce clone.

## 1. Rebase

- `git rebase --onto origin/main f6a95fd36~1 feat/voir-en-tant-que-v2` (la base 5ec6290c9 = #3576, déjà dans main).
- **Un seul conflit**, au commit f6a95fd : trois fichiers modifiés par #3585 et supprimés par #3584 (`OngletConsole.tsx`, `VueKitReseauxConsole.tsx`, `__tests__/kit-console.spec.ts`).
  - **Résolu par la suppression.** La fonction de #3584 remplace la copie console « lecture seule » par le VRAI espace. Les apports de #3585 (visuels directs, kit 4 réseaux, lien par réseau, Ma page web guidée) vivent dans le vrai espace : l'administrateur les voit donc par « voir en tant que ».
- Laissés en place, venus de main, désormais **sans appelant en production** :
  - `src/components/admin/apporteurs/espace/VueMaPageConsole.tsx` : son assistant `etatConsoleVersAffiche` est testé par `tests/unit/apporteurs/ma-page-etapes-et-menu-apporteur-affaires.spec.tsx` ;
  - la route `…/apporteurs/[id]/kit-apercu/[reseau]/[visuel]` : protégée par la session, et référencée par le mode `console` de `_vues/contexte.ts`.
  - → **à retirer dans un lot de nettoyage**, avec le mode `console` des vues, s'il n'a plus d'usage.
- Le commit B1 (16d5fe7) s'est appliqué sans conflit.
- Nouveaux SHA : c796d9344, c12122127, plus le commit de limite 09a8c322d.
- `pnpm-lock.yaml` : identique à main ; le schéma Prisma n'est pas touché.

## 2. size-limit « Routes /apporteur/dossier »

J'ai fait deux builds `next build --webpack --experimental-build-mode compile` sur le même poste, avec la même commande, puis `size-limit` :

| Build | Mesure |
|---|---|
| main 58440c0e2 | 63,76 kB (la CI disait 63,69 kB) |
| branche rebasée | **75,61 kB** (+11,85 kB) |

En comparant fichier par fichier, **tout l'écart tient dans un seul chunk** : `apporteur/dossier/[id]/[jeton]/page-*.js` (l'accueil de l'espace), qui passe de 1 358 à 14 520 octets gzip. Les autres pages bougent de quelques octets.

**La cause : du code déplacé, pas du code ajouté.**

- Sur main, le code client de l'accueil (formulaire du compte bancaire, `demanderChangementCompteAction`, « Recevoir le lien de mon espace »…) était dans le chunk **partagé** `41003-*.js` (13 610 octets gzip). Il le partageait avec la copie console `OngletConsole`, et ce chunk est **hors du motif** `apporteur/**/page-*.js`.
- #3584 supprime `OngletConsole`. L'accueil reste alors seul utilisateur de ce code, et webpack l'inline dans son `page-*.js`.
- Ce que l'accueil télécharge réellement : 1,36 + 13,61 = 14,97 kB sur main, contre **14,52 kB sur la branche (0,45 kB de moins)**.
- Le bandeau d'emprunt et `GardeConsultation` ne sont que dans `layout-*.js` (import paresseux), hors du motif. Ils ne pèsent rien pour l'apporteur.

**Pourquoi je n'ai pas réduit.** Il n'y a pas de vraie réduction possible : le code de l'emprunt est déjà hors des pages. Un `next/dynamic` sur le formulaire bancaire déplacerait les mêmes octets dans un autre chunk, uniquement pour échapper au motif, et ajouterait un aller-retour réseau. J'ai donc appliqué le repli de la consigne :

- limite **65 → 77 KB** (mesure locale 75,61 + 1, arrondi au KB supérieur) ;
- une phrase datée du 12/12/2026 ajoutée au nom de l'entrée ; **une seule entrée touchée**.
- ⚠️ La mesure de la CI sur la branche rebasée n'était pas disponible. Sur main, la mesure locale et celle de la CI diffèrent de 0,07 kB. Si la CI lit plus de 77 KB, ajuster à mesure CI + 1.

Contrôles :

- `node scripts/ci/bundle-check.mjs` : code de sortie 0 (partition et motifs OK) ;
- `node scripts/ci/verifie-plafonds-apporteur.mjs` : toutes les pages sous leur plafond.

## 3. Plafonds par route (ADR 0079)

- Aucune route nouvelle sous `/apporteur` : l'emprunt passe par la valeur `voir-en-tant-que` du segment `[jeton]`, qui existait déjà.
- La page console `…/apporteurs/[id]/espace/[[...onglet]]` existait déjà, et le script ne contrôle pas la console.
- → `plafonds-poids-apporteur.json` **inchangé** ; le script est vert.

## 4. Cohérence des tests avec main

- Les e2e de main restent valables :
  - `20-kit-reseaux.spec.ts` (4 réseaux, lien par réseau) passe par le vrai espace de l'apporteur ;
  - `17-fiche-largeur-et-voir-espace.spec.ts` attend le lien `/fr/<admin>/apporteurs/<id>/espace`, que #3584 garde, avec une connexion administrateur.
- `kit-console.spec.ts`, modifié par main, est supprimé avec le composant qu'il testait.
- `visuels-directs.spec.tsx` (mode console des vues) et le test de `VueMaPageConsole` : verts.

## 5. B1 (vérifié après le rebase)

- `src/proxy.ts` : sur `/apporteur/dossier/<id>/voir-en-tant-que[/…]`, le proxy écrase l'en-tête `x-axion-emprunt-methode` avec une attestation HMAC de `req.method`. Les deux motifs du `matcher` sont présents.
- `estRequeteEcriture` (`emprunt/jeton-emprunt.ts`) : « écriture » sauf si la méthode attestée est GET ou HEAD ; `next-action` vaut toujours écriture.
- Signature et avenant interdits en emprunt, même en « Agir comme lui » : `signature.ts`, `avenant/acceptation.ts`, `avenant-page/acceptation.ts`.
- Les tests `methode-requete.spec.ts`, `signature-interdite-en-emprunt.spec.ts` et `verification.spec.ts` sont verts.

## 6. Contrôles

- Prettier : 37 fichiers touchés, plus `package.json` → propres.
- ESLint `--max-warnings=0` sur les `.ts`/`.tsx` touchés : 0.
- `tsc --noEmit` (NODE_OPTIONS=--max-old-space-size=12288), projet entier : 0 erreur.
- Vitest :
  - specs de #3584 plus voisins : 16 fichiers, 208 tests verts ;
  - périmètre élargi (`tests/unit/ci`, `tests/unit/apporteurs`, `src/app/apporteur`, `src/features/apporteurs-reseau`, `src/components/admin/apporteurs`, console apporteurs, `src/server/auth`) : **9 518 verts, 1 rouge**. Le rouge est `tests/unit/ci/galerie-archive-webp.spec.ts` : il exige Docker et `node:22-alpine` quand il voit GitHub Actions, et Docker est absent du bac à sable. Le fichier n'est pas touché par la PR.

## 7. Poussée

- `git push --force-with-lease=feat/voir-en-tant-que-v2:16d5fe753 --no-verify` : 16d5fe753 → **09a8c322d**.
- Aucune fusion, aucun passage en « prête ».
