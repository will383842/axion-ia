# Relecture PR #4036 — tête 8b181407 (lecture seule, Opus)

**Verdict : BON** (aucun point bloquant ; deux remarques mineures non bloquantes en fin).

Périmètre : masque du nom de l'entreprise, des coordonnées et du SIRET avant la prise d'une demande.
Le nom d'entreprise dans les 3 e-mails avant la prise relève d'une décision déjà prise : non examiné.

## Points vérifiés

1. **SIRET hors de la charge du job e-mail avant la prise** : OK.
   - `src/server/equipe/demandes/informer.ts:158-165` : `siret` est retiré du bloc commun et n'est posé que dans la branche `!regimeApplique` (l. 165).
   - Garde : `src/server/equipe/demandes/__tests__/informer-garde.spec.ts:80-81` (absent sous le régime, ni comme clé ni dans la charge sérialisée) et l. 95 (toujours présent hors régime). Les cas `prise_en_charge` et `non_ecrit` (l. 127-136, 155-164) l'excluaient déjà ; `doublon` en hérite.
   - Aucun gabarit d'e-mail ne lit `siret` dans la charge (seul l'exemple d'aperçu `src/server/email/apercu/payloads-exemple.ts:410` le porte) : pas de rendu cassé.

2. **`coordonneesMasquees` déplacé dans `src/lib/equipe/`** : OK.
   - `src/lib/equipe/coordonnees-masquees.ts:7-12` (fonction + deux constantes, logique inchangée).
   - Appelants : `src/app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts:9` et `src/server/equipe/demandes/acces-collaborateur.ts:15`. Plus aucune définition ni import résiduel depuis `lecture.ts` (vérifié dans tout `src/`).

3. **En-tête de `acces-collaborateur.ts`** : complet (`src/server/equipe/demandes/acces-collaborateur.ts:9-10`) : SIREN/SIRET jamais exportés, et masque du régime nommé.

4. **Couverture du masque** : OK.
   - Espace « Demandes » : `lecture.ts:154-158` (entreprise, nom, téléphone, e-mail, message nuls sous le masque) ; test `lecture-masque-coordonnees.spec.ts:83-84` (aucune trace du nom d'entreprise ni du SIRET dans l'objet sérialisé) et l. 104 (visible après acceptation).
   - « Ma page » (écran et export) : `acces-collaborateur.ts:103-111` ; `regime` ajouté au `select` (l. 75). L'export JSON (`ma-page/demandes-contact/export/route.ts:34`) appelle la même fonction, et porte toujours `Cache-Control: private, no-store` (l. 16) + `noindex`. Test neuf `ma-page/demandes-contact/__tests__/acces-demandes-contact-regime.spec.ts` : masqué avant acceptation, visible après, inchangé hors régime. La ville reste visible (attendu).

5. **Interrupteurs / migrations** : aucun. Les 15 fichiers du diff ne touchent ni `prisma/`, ni un registre d'interrupteurs, ni une valeur par défaut d'interrupteur.

6. **Régressions** : aucune constatée.
   - Vitest sur la tête de la PR : 122 fichiers / 1 416 tests verts (`src/lib/equipe`, `src/server/equipe/demandes`, espace `demandes`, `ma-page/demandes-contact`), plus `apporteurs-compteurs-a-traiter.test.ts` (9 tests) verts.
   - `tsc --noEmit` : aucune erreur sur les fichiers touchés.

## Remarques mineures (non bloquantes)

- `src/server/equipe/demandes/acces-collaborateur.ts:10` : l'en-tête dit « le nom, les coordonnées et l'entreprise du client » ; le **message** est aussi masqué (l. 111) mais n'y est pas nommé (il l'est dans le commentaire l. 101). À aligner à l'occasion.
- `src/lib/equipe/coordonnees-masquees.ts:3` : « Le masque est posé ICI, à la lecture » date de l'ancien emplacement ; le fichier ne fait plus que définir la règle, appliquée par les deux lecteurs.
- Hors brief : la PR embarque aussi des changements de console (libellés du journal collaborateur, liste unique des motifs d'arrêt, filtre `?file=` retiré pour une file). Relus : sans effet sur les données personnelles.
