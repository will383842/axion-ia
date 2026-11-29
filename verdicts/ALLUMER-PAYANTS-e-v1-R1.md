VERDICT A CORRIGER sha=29725bf0 (R1) : tests/tableau/allumer-payants-e-v1.test.ts:20 et :25 — 2 erreurs TS2345 neuves (tsc --noEmit : 162 erreurs sur master, 164 sur la branche ; les 2 en plus sont dans ce fichier) ; typer les doubles `lire` (ex. `as never`, comme le fait déjà prete-avec-remarques-reglage-v20j.test.ts) puis relancer tsc.

Détail :

- Tête vérifiée : 29725bf05119cb042c2947fa04cff52ede456db9 (2 commits au-dessus de master, diff à trois points : 9 fichiers, +132/−41). Pas de « TÊTE CHANGÉE ».
- Périmètre : rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret. Cohérent avec le nom de la branche : 2 lecteurs de réglage (`tableau-remarques.ts`, `prete-avec-remarques-iv.ts`) passent de « seul `true` allume » à « seul `false` écrit éteint », lecture en échec = éteint (défaut sûr). Tests existants v20j / v21q élargis comme annoncé ; fichier d'inventaire mis à jour (états `allume`, motifs).
- Tests lancés (vitest 5.1.2) : allumer-payants-e-v1, prete-avec-remarques-reglage-v20j, prete-avec-remarques-reglage-v21q, interrupteurs-inventaire → 4 fichiers, 44 tests, tous verts. Chaque comportement (absent → allumé, false → éteint, autre valeur → allumé, lecture qui lève → éteint, défaut transmis = true) a un test nommé.
- Environnement : `pnpm install --frozen-lockfile` impossible (magasin pnpm en lecture seule) ; repli `npm install --no-package-lock` (versions possiblement différentes du lockfile pnpm). Le comptage tsc (162 → 164) vient de ce même environnement des deux côtés, donc la différence est imputable à la branche. tsc demande NODE_OPTIONS=--max-old-space-size=6000 (sinon OOM).
- Défaut réel : `preteAvecRemarquesActive(lire?)` attend un lecteur générique `<T>(id, defaut: T) => Promise<T>` ; `vi.fn(absent)` (l.20) et `async () => false` (l.25) ne lui sont pas assignables. Les tests passent à l'exécution (vitest ne type-check pas) mais `pnpm verifier` (tsc --noEmit) rougirait.

REMARQUES NON BLOQUANTES (suivi) :

- Le jeu d'inventaire ajoute `epingles.articlesAuto` (3 clés d'exclusion « memoire ») et `facecamAnimee.ameliorerPrise` : correctifs d'inventaire sans lien direct avec les deux réglages, sans changement de code source. À confirmer que le garde d'inventaire les exigeait.
- Aucun test dédié au comportement de `epingles.articlesAuto` (allumé par défaut) dans cette branche.
