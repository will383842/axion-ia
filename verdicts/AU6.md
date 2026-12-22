# AU6 — commission transmise à Axion Partners

Verdict : FAIT

- PR : #4531 (brouillon), branche `claude/au6-commission-partners`
- `src/server/partners/commission.ts` appelle désormais le moteur du réseau d'apporteurs ; plus de seconde formule. Moteur non modifié, aucun montant déjà calculé côté apporteurs ne change.

## Écarts trouvés (termes généraux)

- Base : HT des deux côtés, pas d'écart.
- Arrondi : à l'inférieur côté Partners, au centime le plus proche côté moteur. Aligné.
- Formation longue, accompagnement individuel, Journée IA : règle unique côté Partners, règle dépendant du contrat signé côté moteur. L'événement ne connaît pas l'apporteur : la ligne part « à qualifier », sans montant.
- Prestations récurrentes (maintenance, abonnement…) : exclues par le moteur, commissionnées côté Partners. Aligné (« à qualifier »).
- Formation dont la durée et le prix public ne correspondent à aucun palier du moteur : « à qualifier », plus de montant déduit.
- Site web : déjà « à qualifier », inchangé (dépend aussi du contrat).

## Non couvert par ce calcul

- Même SIREN que l'apporteur, dates de protection, une seule commission par commande, avoirs : ces contrôles du moteur demandent l'apporteur ou la facture, absents de l'événement « devis signé ». À faire côté Partners avant d'ouvrir le canal.
- Le calcul est fait ligne par ligne (format actuel), le moteur sur la commande : écart d'arrondi possible de quelques centimes sur un devis à plusieurs lignes.

## Format

- Inchangé (champs, types, unités).
- Changement qui serait utile, NON fait : distinguer « aucune commission » et « dépend du contrat signé » de « à qualifier » (aujourd'hui un seul motif).

## Tests joués

- Vitest : `partners`, `partners-sync` et concordance (24 fichiers, 401 tests verts) ; voisins (77 fichiers, 1324 tests verts).
- Témoin : 11 des tests modifiés ou ajoutés échouent avec l'ancien `commission.ts`.
- Canal éteint : `commission-canal-eteint.spec.ts` (ni lecture, ni file, ni réseau).
- ESLint, Prettier, `tsc --noEmit`, `partners:inertie`, `partners:cliquet-ecrivains` : OK.
- Non joués ici : tests d'intégration (Postgres) et E2E.

## Reste

- CI de la PR, relecture, passage en « prête ».
- À confirmer par Will : laisser « à qualifier » les prestations dont la commission dépend du contrat signé.
