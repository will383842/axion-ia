# Relecture PR #4041 (tête f7b22eb2) — lecture seule

**Verdict : A CORRIGER (mineur)** — les 4 points demandés sont corrigés ; un garde-fou existant est devenu muet.

## Les 4 points
1. **Plus de doublon MESSAGE_\*** — BON. Définis une seule fois dans `src/server/equipe/demandes/garde-messages.ts:5-9` ; `garde-clic.ts:45-57` les importe et les ré-exporte ; `textes-garde.ts:5-7,38,42-47` les importe.
2. **garde-actions.spec.ts boucle sur la liste exportée** — BON. `garde-actions.spec.ts:89` : `for (const raison of RAISONS_REFUS)` (import ligne 37, liste exportée `garde-messages.ts:569`).
3. **carte-garde.spec.tsx vérifie la phrase exacte « emprunt »** — BON. `carte-garde.spec.tsx:91-95` : `toBe(...)` sur la phrase complète + absence de « lui-même ».
4. **Rendu VueDemandesV10 avec `refus`** — BON. `_v10/__tests__/offres-en-cours-doublon.spec.tsx:106-120` : deux demandes, refus sur la 1re, phrase présente une seule fois (`split` → 2 morceaux), dans la carte 1 et absente après `id="demande-offre-2"`. Le `<li id="demande-…">` existe (`VueDemandesV10.tsx:86,114`).

## Autres vérifications
- Aucun interrupteur touché ni allumé : aucun fichier d'interrupteur dans le diff.
- Aucune migration : aucun fichier `prisma/` dans les 15 fichiers du diff.

## À corriger
- `src/server/equipe/demandes/__tests__/offre-textes-et-coordonnees.spec.ts:38-43` : le test « le message d'acceptation refusée ne promet pas « sans conséquence » » découpe `garde-clic.ts` entre `"export const MESSAGE_APRES_HEURE"` et `"type Raison"`. Ces deux chaînes n'y sont plus (déplacées dans `garde-messages.ts`) : `indexOf` rend -1, la tranche est vide, le test passe **sans rien vérifier**. Le faire lire `garde-messages.ts` (de `export const MESSAGE_APRES_HEURE` à `export const RAISONS_REFUS`).
