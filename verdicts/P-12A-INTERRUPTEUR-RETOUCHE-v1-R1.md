VERDICT A CORRIGER sha=5aca6bee (R1) : tests/retouche-prise/retouche-prise.test.ts:235 erreur tsc neuve TS2345 — `mockImplementationOnce(async () => { await attente; })` rend Promise<void> là où `parametres.enregistrer` attend Promise<Parametre> ; faire `async (p) => { await attente; return p; }` (ou `as never`).

Détail (tête vérifiée : 5aca6bee3a47d555dfeb6efbba7c37c3ae2fc584, 2 commits sur master d40dfd6f) :

- Périmètre : 7 fichiers, +422/−4. Service `reglage-retouche-prise.ts`, action, page, composant, 1 test neuf, 2 tables d'inventaire. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Cohérent avec le nom de branche.
- Tests lancés : `npx vitest run tests/retouche-prise tests/usine/interrupteurs-inventaire.test.ts` → 2 fichiers, 50 tests verts.
- Inventaire : sur `origin/master` seul, `interrupteurs-inventaire.test.ts` est ROUGE (2 tests : clé `epingles.articlesAuto*` ni en table ni exclue). La branche l'élargit (`divers.test.ts` : 1 constante + 3 exclusCles, nombre 0→1 / 0→3 ; `facecam-animee.test.ts` : `ameliorerPrise` éteint, 9→10). Le motif de `divers` colle au code réel. Les entrées « épingles » sont hors sujet du nom de branche mais nécessaires pour que l'inventaire passe : à signaler, pas bloquant.
- Comportements → tests nommés : défaut éteint, seul `true` exact allume, lecture qui lève = éteint, écriture refusant le non-booléen, action allume/éteint + journal + revalidation, pas de ligne de journal si valeur inchangée, refus de 9 valeurs non booléennes (CHOIX_INCONNU, rien écrit), sans session, composant (défaut, allumé, optimiste, désactivé pendant l'enregistrement, retour arrière sur échec et sur exception), page (redirection, titre/paragraphe, actif). Aucun appel réseau (fetch interdit dans afterEach). Tout est couvert.
- `npx tsc --noEmit -p .` (NODE_OPTIONS=--max-old-space-size=6000, un tsc par défaut meurt en OOM) : master 139 fichiers en erreur ; branche 140. Seule différence : `tests/retouche-prise/retouche-prise.test.ts(235,73)` TS2345 (ci-dessus). Les 139 autres préexistent.
- Mutations : non lancées.

REMARQUES NON BLOQUANTES :

- Le test n'attrape pas le cas « deux bascules rapides » (la transition désactive l'interrupteur, donc peu probable).
- Le mini-banc de crochets React remplace `useState`/`useTransition` : il ne prouve pas le rendu DOM réel.
