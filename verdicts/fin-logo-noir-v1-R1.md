VERDICT OK sha=e5a7c9d4 (R1) — 3 fichiers (+350, tous nouveaux : logo-construit.ts, FinLogoNoir.tsx, fin-logo-noir.test.ts), 14/14 tests verts, 6/6 mutations tuées, tsc strict OK sur le module pur
Tête vérifiée : e5a7c9d4d0b15b7a4bca4f0b17d539907b992f66 (un seul commit sur master). Pas de « TÊTE CHANGÉE ».

Périmètre : aucun fichier sous .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret. Diff petit et cohérent avec video/fin-logo-noir-v1. Aucun fichier existant modifié (le logo `logo-axion-fond-sombre.png`, la palette et FPS existent déjà ; même import que CarteFinAxion.tsx). Effet éteint (`FIN_LOGO_NOIR_ACTIF = false`), rien ne l'appelle.

Exactitude relue à la main :

- Phases : révélation lissée 0→40 %, tenue jusqu'à 75 %, voile 75→100 % ; dernière image à t = durée ⇒ voile = 1 (testé pour 7 durées).
- Durée bornée 1,5–4 s, NaN → 1,5 s ; t borné à [0, durée], NaN → 0.
- Géométrie : 1080×1920 → côté 378, bas 1149 < 1209 (63 %) ; 1920×1080 → 280, bas 680 < 680,4 ; 1080×1080 → 280 ; 720×1280 et 1280×720 couverts. Entrées invalides → côté 0.
- Composant : temps ramené sur nombreImages-1, donc la dernière image tombe sur la fin ; cas nombreImages ≤ 1 géré.

Tests lancés : `vitest run tests/briques/fins/fin-logo-noir.test.ts` → 14 passed (module pur et composant copiés dans un dossier isolé, avec le vitest du dépôt axion-ia ; voir remarque 1).
Mutations (toutes détectées) : FONDU_NOIR_DEBUT 0,75→0,7 (3 échecs) ; REVELATION_FIN 0,4→0,45 (2) ; retrait du « − 1 » de la bande (1) ; floor→ceil sur y (1) ; opaciteLogo 1→0,9 (3) ; DUREE_LOGO_MAX_MS 4000→5000 (2).

Promesses ↔ tests : phases (« 0 → 40 % », « 40 → 75 % … dernière image noire »), monotonie/bornes, bornes de durée (courte, longue, hors plage/NaN, dernière image noire pour toutes les durées), géométrie (carré ≤ 35 %, centré, hors bande 63–70 %, entrées invalides), pureté/interrupteur éteint/logo de la charte. Aucun comportement central sans test.

REMARQUES NON BLOQUANTES :

1. Non exécutés ici : `pnpm install --frozen-lockfile` (magasin pnpm en lecture seule), donc ni `npx tsc --noEmit -p .` complet ni vitest avec la config du Studio. Le module pur passe `tsc --strict` ; `FinLogoNoir.tsx` n'a pas été typé (import png et props calqués sur CarteFinAxion.tsx). À confirmer par la CI du Studio.
2. Le test du composant ne vérifie que des chaînes de source ; aucun rendu Remotion (valeur de `clipPath` à l'image 0 et à la dernière image, voile à 1). Un test de rendu serait un plus.
3. Pour une fin de 1,5 s à 25 i/s le voile ne couvre que ~9 images : choix de design, pas un défaut.
4. La géométrie n'est pas testée sur un format très large ou étroit (ex. 3840×800) ; la logique min(...) le gère, non prouvé.
