VERDICT OK sha=47da786f (R1) — 3 fichiers (+689, aucun hors périmètre), vitest flou-mouvement.test.ts 33/33 verts, tsc : 0 erreur de source, 13 erreurs de typage dans le test lui-même (voir remarques), aucune mutation lancée
REMARQUES NON BLOQUANTES :

- Tête vérifiée : 47da786f4dd3be827fddcaeb4bce264b39bf657b (pas de « TÊTE CHANGÉE »).
- Diff : src/briques/motion/camera-couverture/flou-mouvement.ts (112), studio-rendu/compositions/commune/ecrans-couverture/FlouMouvement.tsx (50), tests/briques/motion/flou-mouvement.test.ts (527). Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret ; cohérent avec le nom de la branche. Interrupteur FLOU_MOUVEMENT_ACTIF = false, composant non branché.
- Relecture de la brique : pas de défaut réel trouvé. Vitesse = différence sur 1/ips ; ips <= 0 donne une vitesse nulle ; mouvement nul donne un écho unique opaque ; décalage borné à 12 px par mise à l'échelle du vecteur ; rotation bornée à 12° ; opacités 1/(i+1)², somme max ≈ 1,464 < 1,6 ; valeurs non finies neutralisées ; -0 normalisé.
- Chaque comportement ajouté a un test nommé (interrupteur éteint, plafonds, vitesse nulle, ips invalide, 1/ips, t-1/ips, rotation seule, opacités, bornes px/°/échos, non finis, déterminisme, 9:16 et 16:9, composant, gardes statiques).
- Aucune fiche fournie : l'élargissement des tests de master que la fiche dit figer n'a pas pu être vérifié (le diff n'en modifie aucun).
- À COMBLER DANS UNE PR DE SUIVI :
  1. Typage du test : `npx tsc --noEmit -p .` passe de 162 erreurs (master) à 175 (branche). Les 13 nouvelles sont toutes dans tests/briques/motion/flou-mouvement.test.ts (lignes 205, 209, 211, 237, 239, 252-259) : TS2554 « Expected 2-3 arguments, but got 1 », car l'aide `ligne(...)` (l. 30) est appelée avec un seul argument. Les tests passent à l'exécution. Aucune erreur dans les deux fichiers de source. tsc est déjà rouge sur master, donc pas de régression de CI à elle seule, mais à corriger (valeurs par défaut des paramètres de `ligne`).
  2. Mutations non exécutées dans ce passage : à lancer en suivi (opérateur de `fraction`, borne `plafond`, signe de `-vx`, 1/(i+1)²).
  3. Premier passage de tsc : plantage mémoire avec la configuration par défaut ; relancé avec --max-old-space-size=6144.
