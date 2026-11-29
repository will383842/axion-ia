VERDICT A CORRIGER sha=a80d240a (R1) : 3 tests existants non mis à jour échouent (CI rouge) — tests/retouche-chat/allumer-lecteur-chat-v20k.test.ts:68, tests/retouche-chat/conformite-generateur.test.ts:50, tests/retouche-chat/demo-allumee-v21r.test.ts:74 : ils exigent « facecam-animee absent → éteint » ; les élargir comme generateurs.test.ts (exclure aussi facecam-animee).

Détail (tête vérifiée : a80d240a1b088834e79d84a70ab4a98c8db08e96, pas de « TÊTE CHANGÉE »)

Diff : 11 fichiers, +159/−23. Petit et cohérent avec la branche. Ni .github/**, ni deploiement/**, ni outils/gardes/**, ni scripts/echecs-connus.json, ni secret.

Code source (2 fichiers) :

- `generateurs.ts` : `RETOUCHE_ALLUMEE_PAR_DEFAUT` devient ["facecam-animee","demo-facecam"].
- `RetoucheChatGenerateur.tsx` : le défaut de `retoucheChat.coller` passe de false à true.
- La logique est correcte : `false` écrit, une autre valeur écrite ou une lecture qui lève donnent « éteint ».

Tests lancés (vitest, sous-ensemble : tests/retouche-chat, retouche-gratuite-reglage, interrupteurs-inventaire, tests/usine/inventaire) : 4 échecs sur 1071.

- Le nouveau fichier `allumer-payants-b-v1.test.ts` passe. Il couvre facecamAnimee (absent, null, false, autres valeurs, lecture qui lève, autres générateurs) et coller (absent, false, panne).
- Les tests modifiés par la branche passent.
- ÉCHEC 1 : `allumer-lecteur-chat-v20k.test.ts:68` (« facecam-animee: expected true to be false »). Il passe sur master.
- ÉCHEC 2 : `conformite-generateur.test.ts:50`, cas « facecam-animee ». Il passe sur master.
- ÉCHEC 3 : `demo-allumee-v21r.test.ts:74` (« facecam-animee: expected true to be false »). Il passe sur master.
- Ces trois échecs sont des régressions introduites par la branche : le défaut de facecam-animee change et les tests qui le figeaient n'ont pas été élargis. La CI est rouge.
- ÉCHEC 4 : `v4-inchange.test.ts:290` (planScenes). Il échoue aussi sur master : préexistant, sans lien avec la branche.

tsc (`npx tsc --noEmit -p .`, avec `--max-old-space-size=6000`) : 162 erreurs sur la branche, 162 sur master. Aucune erreur neuve.

Je n'ai pas lancé la suite complète : d'autres tests figeant « éteint par défaut » pour facecam-animee ou pour `coller` peuvent exister. Après correction, relancer toute la suite avant de repasser en relecture.

Mutations : non lancées.

REMARQUES NON BLOQUANTES :

- Le test « aucun appel réel ni réseau » de `allumer-payants-b-v1.test.ts` ne prouve rien tout seul : `fetch` n'est appelé que si un autre test le déclenche.
- La branche ajoute aussi `epingles.articlesAuto` (1 constante, 3 exclusCles) et `facecamAnimee.ameliorerPrise` à l'inventaire. Ce sont des mises en conformité d'inventaire hors du nom de la branche ; à confirmer qu'elles sont voulues.
