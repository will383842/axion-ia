BON

# Verdict #4029 (relecture ter)

Tête relue : 2605e3357a498de76ad5cdd12b40fa50270dd83c. Delta relu depuis bef781a8 : `textes-garde.ts` et `__tests__/carte-garde.spec.tsx` (dossier `src/app/apporteur/dossier/[id]/[jeton]/demandes`).

## Constats

- `termineeLigne` ne contient plus « Tant qu'Axion-IA.com s'en occupe, vous ne pouvez pas déclarer cette entreprise. » Il reste : « Axion-IA.com s'est occupé de cette demande. Ce n'est pas une pénalité, et vos autres entreprises ne sont pas touchées. » Phrases courtes, français simple.
- Recherche dans toute la tête de la PR (code, tests, e-mails, docs) de « ne pouvez pas / plus déclarer », « impossible / interdit de déclarer » : aucune occurrence. Les seules phrases proches (« personne d'autre ne peut déclarer cette entreprise », contrat 2.8) parlent des autres apporteurs, restent exactes et ne sont pas touchées.
- Tests cohérents : l'ancienne attente positive devient `not.toContain("vous ne pouvez pas déclarer")` ; un test de garde lit `textes-garde.ts` et refuse la formule. Les fichiers de test de la PR passent : 14 fichiers, 150 tests verts.

## Réserves (mineures, sans blocage)

- `carte-garde.spec.tsx:193-199` : le garde ne reconnaît que la formule exacte « vous ne pouvez pas déclarer » (avec accent). Une variante (« vous ne pouvez plus déclarer », « déclarer » sans accent) ne ferait pas rougir. Correction possible : élargir l'expression à `/ne pouvez (pas|plus) d[ée]clarer/i`.
