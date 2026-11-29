VERDICT OK sha=fff324e0 (R1) — 2 fichiers (par-generateur.ts +455, par-generateur.test.ts +422), vitest tests/briques/rythme-video 177/177 verts (50 du fichier), tsc --noEmit 0 erreur, mutations : id visage dans cas-concret tué, retrait de Object.hasOwn tué, retrait du garde CRANS_PERMIS survivant (équivalent)

Tête vérifiée : fff324e0eb31aed58bef629f958cecb2014aa2f3 (pas de « TÊTE CHANGÉE »).

Périmètre : seulement `src/briques/rythme-video/effets/par-generateur.ts` et `tests/briques/rythme-video/par-generateur.test.ts`. Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret. Cohérent avec le nom de la branche. Aucun test de master modifié (diff additif seul, 877 insertions, 0 suppression).

Limite d'environnement : `pnpm install` impossible (magasin pnpm en lecture seule), `npm ci` impossible (pas de package-lock). Les tests et tsc ont été lancés avec le `node_modules` du dépôt axion-ia lié dans le clone (vitest 2.1.9, tsc). Les 4 fichiers de tests de la brique rythme-video passent ; tsc rend 0 erreur.

Promesses -> tests nommés : 9 générateurs et ordre, 4 niveaux par ligne, ids existants au catalogue, escalier aucun ⊆ sobre ⊆ standard ⊆ dynamique, cohérence avec CRANS_PERMIS / DOSAGE_DEFAUT_CODE par générateur, tableau-anime ↔ tableau, facecam-animee sans famille V/P/L, effets exigeant un visage seulement chez les filmés, neutre/inconnu/clé héritée/non-chaîne -> [] et « aucun », matrice gelée, 9:16 et 16:9 courte/longue durée.

REMARQUES NON BLOQUANTES :

- Le garde `niveauxPermis(...).includes(niveau)` dans `effetsPermis` n'est tué par aucun test (mutation survivante) : les lignes de la matrice sont déjà vides aux niveaux fermés, donc la mutation est équivalente aujourd'hui. Un test qui injecterait un CRANS_PERMIS plus étroit (mock) le prouverait ; le test « niveau fermé par CRANS_PERMIS -> [] » ne discrimine pas.
- Pas de fiche fournie : l'exactitude de la matrice B.3 elle-même (choix des ids par générateur) n'a pu être comparée qu'aux règles écrites dans l'en-tête du fichier, pas au plan privé.
